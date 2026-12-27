# The example section

A lantern swings from side to side. Touch while it is over the post, once each swing, to light it.

## Levels

```wv
game "Lantern Pier" { kind: example }
look evening { time: dusk, sky: #45306b, horizon: #ffae7a, glow: #ffc861 }
level "First Light" { look: evening, swings: 6, need: 3, speed: 0.3 }
```

`swings` is 3 to 20, `need` is how many of them must be lit, `speed` is 0 to 1.
