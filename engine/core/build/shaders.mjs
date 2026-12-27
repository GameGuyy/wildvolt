// Makes shaders shorter for the page, which holds them as text.

/** Shaders, and parts of them, are long texts that begin like this. */
const SHADER = /`(#version|\$\{[A-Z_]+\}|\n(uniform|layout))[^`]*`/g;

/** Drops the comments and needless spaces of the shaders in a source file. */
export const tightShaders = (source) => source.replace(SHADER, (text) => (/void main|\bvec\d/.test(text) ? tight(text) : text));
function tight(shader) {
  let out = '';
  for (const line of shader.split('\n')) {
    if (/^`?#/.test(line)) { out += `${out && !out.endsWith('\n') ? '\n' : ''}${line}\n`; continue; } // these need a line of their own
    const code = line.replace(/\/\/.*$/, '').trim().replace(/ ?([=*/<>(){},;?:&|]) ?/g, '$1').replace(/([\w.)\]]) ([+-]) (?=[\w.(])/g, '$1$2');
    out += /[;{},(]$/.test(code) || !code ? code : `${code}\n`;
  }
  return out;
}

/** What the language of shaders has names for, of those that are used. */
const KNOWN = new Set(`void float int uint bool sampler2D sampler2DArray samplerCube uniform const return else for while break continue discard precision highp mediump lowp
  layout location flat struct true false version define ifdef ifndef endif std140 main length normalize dot cross mix clamp min max abs sin cos tan atan pow exp exp2 log sqrt
  inversesqrt floor fract ceil mod step smoothstep texture textureLod textureSize texelFetch reflect refract sign dFdx dFdy fwidth transpose inverse any all not lessThan
  greaterThan equal round trunc asin acos distance faceforward inout out`.split(/\s+/));
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Long words of the language of shaders. core/page/gl.js tells every shader what the short ones stand for. */
export const WORDS = { float: '_f', vec2: '_2', vec3: '_3', vec4: '_4', smoothstep: '_s', normalize: '_n' };

/** Gives names that stand only in shaders two letters, the same in all, since shaders are put together from parts. What is asked for by name elsewhere keeps its own. */
export function shortInShaders(script) {
  const isShader = (text) => /\bvec\d\b|void main|gl_/.test(text);
  const texts = /`(?:[^`\\]|\\.)*`/g;
  const outside = new Set(script.replace(texts, (text) => (isShader(text) ? (text.match(/\$\{[^}]*\}/g) ?? []).join() : text)).match(/[A-Za-z_]\w*/g));
  const counts = new Map();
  const taken = new Set([...KNOWN, 'if', 'do', 'in', 'es']);
  for (const [text] of script.matchAll(texts)) {
    if (!isShader(text)) continue;
    for (const [, dot, name] of text.replace(/\$\{[^}]*\}/g, ' ').matchAll(/(\.?)\b([A-Za-z_]\w*)/g)) {
      if (dot || name.length < 3 || outside.has(name) || /^(gl_|[iu]?vec\d|mat\d)/.test(name)) taken.add(name);
      else counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const free = [...LETTERS].flatMap((a) => [...LETTERS].map((b) => a + b)).filter((name) => !taken.has(name));
  const short = new Map([...counts.keys()].filter((name) => !taken.has(name)).map((name, i) => [name, free[i] ?? name]));
  for (const [long, name] of Object.entries(WORDS)) short.set(long, name);
  return script.replace(texts, (text) => (isShader(text) ? text.replace(/\$\{[^}]*\}|\.?\b[A-Za-z_]\w*/g, (name) => short.get(name) ?? name) : text));
}
