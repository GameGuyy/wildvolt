// The words of a game with rewards or rivals: see words.mjs beside this file. A third value 'lines' is for several lines
// that take turns, with ` / ` between them; the room is then for each of them.

/** Read by the page. Only a game with rewards holds them. */
export const REWARD_WORDS = {
  coins: ['Coins', 9], goal: ['Goal', 9], second_round: ['Second round', 18], shop: ['Shop', 9], buy: ['Buy', 8], owned: ['Owned', 10],
  // What a race pays
  pay_place: ['Place', 14], pay_skill: ['Clean driving', 16], pay_goal: ['Goal', 14],
  // Upgrades: the names of the lines, beside `nitro`, and what a step changes
  engine: ['Engine', 8], tyres: ['Tyres', 9], step_of: ['{what} {n}', 14], faster: ['{n} {speed_unit} faster', 24],
  gain_top: ['Top speed', 18], gain_seconds_to: ['0 to {n}', 18], gain_push: ['Push after a {drift:small}', 28], gain_fill: ['{nitro} from a {drift:small}', 28],
  gain_burst: ['Burst', 18], gain_lasts: ['Burst lasts', 18], to_go: ['{n} to go', 9],
  // What to do next
  then_buy: ['Buy {what} for {n}', 30], then_save: ['{what}: {n} coins to go', 36], then_car: ['{n} more stars open {car}', 34], then_car_one: ['1 more star opens {car}', 34], then_next: ['Next: {name}', 30],
  then_again: ['{second_round}: {name}', 36], then_goal: ['Meet the goal to win {name}', 36], then_stars: ['Win all 3 stars here', 36], then_time: ['Beat your best time', 36],
  // Goals
  goal_no_walls: ['Podium, at most 1 hard hit', 28], goal_shortcuts: ['Take every shortcut', 28], goal_one_shortcuts: ['Take a shortcut once', 28],
  goal_perfect_nitro: ['{n} perfect {nitro:small}s', 28], goal_one_perfect_nitro: ['One perfect {nitro:small}', 28],
  goal_long_drift: ['{n} long {drift:small}s', 28], goal_one_long_drift: ['One long {drift:small}', 28], goal_time: ['Under {n}', 28],
  goal_beat_rival: ['Finish ahead of {rival}', 28], goal_any_beat_rival: ['Finish ahead of your rival', 28],
  // Paints, and what else the shop has
  paint: ['Paint', 9], paint_lime: ['Lime', 12], paint_violet: ['Violet', 12], paint_coral: ['Coral', 12], paint_matt: ['Matt', 12], paint_sky: ['Sky', 12],
  paint_black: ['Black', 12], paint_gold: ['Gold', 12], paint_chrome: ['Chrome', 12], paint_of: ['{name} colour', 24], rival_paint: ['{rival} colours', 24],
  flame: ['{nitro} flame', 18], smoke: ['Tyre smoke', 18], shop_rival: ['Beat {rival} {n} more times', 36], shop_paint: ['Win a star in that race first', 36],
  // The rival in the race, and a purse that a broken line lost
  passed_you: ['{rival} passed you', 28], you_passed: ['You passed {rival}', 28],
  purse_lost: ['Stars came over. The part with your coins and upgrades was damaged.', 90],
};

/** Read by the kit, which puts them into the rivals of a game: names and tags of those that the author did not write, and what each mood says. */
export const CAST_WORDS = {
  rival_1: ['Vex', 20], rival_2: ['Juno Ray', 20], rival_3: ['Old Moss', 20], rival_4: ['Pike', 20],
  rival_5: ['Ember Kroll', 20], rival_6: ['Tully Finch', 20], rival_7: ['Bram Holt', 20], rival_8: ['Skye Lark', 20],
  rival_1_tag: ['never lifts', 24], rival_2_tag: ['waves as she passes', 24], rival_3_tag: ['never a scratch', 24], rival_4_tag: ['knows a back road', 24],
  rival_5_tag: ['door-banger', 24], rival_6_tag: ['sings on the straights', 24], rival_7_tag: ['drives like a train', 24], rival_8_tag: ['smiles too much', 24],

  proud_tag: ['born in front', 24],
  proud_says: ['This race is mine. You may watch. / Still here? Brave. Pointless. / I polished my tail lights for you.', 40, 'lines'],
  proud_says_won: ['As expected. Same time next race? / Behind me suits you. Stay there. / I saw you once. In the mirror.', 40, 'lines'],
  proud_says_lost: ['Enjoy it. I will want that back. / My tyres were cold. Obviously. / One for you. I have a wall of them.', 40, 'lines'],
  proud_says_again: ['Last time was luck. Watch this.', 40, 'lines'],

  angry_tag: ['short fuse', 24],
  angry_says: ['Touch my paint and you walk home! / Move, or I move you! / I had no breakfast. Stay away!', 40, 'lines'],
  angry_says_won: ['Slow! Go cry to your mechanic! / HA! Eat my dust and say thanks! / That is what you get! Remember it!', 40, 'lines'],
  angry_says_lost: ['Next race I bring the whole wall! / WHO let you on this road?! / This is NOT over! Not even close!', 40, 'lines'],
  angry_says_again: ['You again! I remember your bumper!', 40, 'lines'],

  sly_tag: ['always has a plan', 24],
  sly_says: ['I looked at the map. Did you? Bye. / Nice car. Shame about your route. / Follow me. Or get lost. Same thing.', 40, 'lines'],
  sly_says_won: ['I was gone before you looked. / Did you see how? No? Good. / I was here early. I had a coffee.', 40, 'lines'],
  sly_says_lost: ['Fine. So you have a plan too. / Hm. Somebody showed you the map. / I let you. Prove that I did not.', 40, 'lines'],
  sly_says_again: ['I know your trick now. All of it.', 40, 'lines'],

  calm_tag: ['never in a hurry', 24],
  calm_says: ['No hurry. The race is long enough. / Breathe. The road comes to you. / I have all day. You do not.', 40, 'lines'],
  calm_says_won: ['Told you. No hurry. / Quick is good. Early is better. / Slow in, quick out. That is all.', 40, 'lines'],
  calm_says_lost: ['Good line. I am taking notes. / Well driven. I mean it. / The road liked you better today.', 40, 'lines'],
  calm_says_again: ['I read my notes about you. Twice.', 40, 'lines'],

  friendly_tag: ['here for the fun', 24],
  friendly_says: ['Race you! Loser buys the tea. / You look fast today. New shoes? / Good luck! Not too much, though.', 40, 'lines'],
  friendly_says_won: ['Got you! You owe me a tea. / That was fun! Once more? / Do not worry. I still like you.', 40, 'lines'],
  friendly_says_lost: ['Wow! Will you teach me that? / You earned that. Tea is on me. / Look at you go! I was waving!', 40, 'lines'],
  friendly_says_again: ['I still owe you a tea. Double it?', 40, 'lines'],
};
