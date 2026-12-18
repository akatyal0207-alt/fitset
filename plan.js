/* FitSet training plans + exercise library (pure data/logic, no DOM). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./exlib.js'), require('./posture.js'));
  else root.Plan = factory(root.LLExLib, root.LLPosture);
})(typeof self !== 'undefined' ? self : this, function (ExLib, Posture) {
  'use strict';

  const DEFAULT_PLAN_DAYS = 5;
  const PLAN_LENGTHS = [3, 4, 5, 6, 7];
  const PLAN_META = {
    3: { name: '3-day', blurb: 'Push, pull, and legs. Monday, Wednesday, Friday.' },
    4: { name: '4-day', blurb: 'Upper / lower, twice a week. Midweek rest.' },
    5: { name: '5-day', blurb: 'Classic split. Chest+bis through arms, rest Saturday and Sunday.', recommended: true },
    6: { name: '6-day', blurb: 'Push, pull, legs twice. Rest Sunday.' },
    7: { name: '7-day', blurb: 'Five-day split plus Saturday full body and Sunday recovery.' },
  };

  const img = id => 'images/exercises/' + id + '/';
  const imgLg = id => 'images/exercises-lg/' + id + '/';
  const imgX = id => 'images/exercises-x/' + id + '/'; // v2.2.0: library additions (one 360 px size, loaded on demand)
  // v2.3.0: gender-matched pictures. One AI-generated model per set (exercises-m: a man, exercises-f: a woman), 600x400,
  // start + end frame like the originals. Not precached: the service worker caches them on first view (IMG_CACHE) and the
  // app warms the chosen set in the background. Any exercise not listed falls back to the original pictures.
  const GPICS = /*GPICS*/ {'m':['Ab_Roller','Alternate_Incline_Dumbbell_Curl','Arnold_Dumbbell_Press','Barbell_Bench_Press_-_Medium_Grip','Barbell_Curl','Barbell_Deadlift','Barbell_Glute_Bridge','Barbell_Hip_Thrust','Barbell_Incline_Bench_Press_-_Medium_Grip','Barbell_Shrug','Barbell_Squat','Bench_Dips','Bent_Over_Barbell_Row','Bent_Over_Two-Dumbbell_Row','Bodyweight_Squat','Butt_Lift_Bridge','Butterfly','Cable_Crunch','Cable_Hammer_Curls_-_Rope_Attachment','Cable_Seated_Lateral_Raise','Chin-Up','Close-Grip_Barbell_Bench_Press','Concentration_Curls','Dips_-_Chest_Version','Dumbbell_Bench_Press','Dumbbell_Bicep_Curl','Dumbbell_Flyes','Dumbbell_Lunges','Dumbbell_Rear_Lunge','Dumbbell_Shoulder_Press','Dumbbell_Step_Ups','Face_Pull','Flat_Bench_Lying_Leg_Raise','Front_Barbell_Squat','Goblet_Squat','Hammer_Curls','Hyperextensions_Back_Extensions','Incline_Dumbbell_Press','Incline_Push-Up','Inverted_Row','Leg_Extensions','Leg_Press','Leverage_Chest_Press','Lying_Leg_Curls','One-Arm_Dumbbell_Row','Pullups','Push-Ups_-_Close_Triceps_Position','Pushups','Reverse_Flyes','Romanian_Deadlift','Scapular_Pull-Up','Seated_Cable_Rows','Seated_Leg_Curl','Side_Lateral_Raise','Single_Leg_Glute_Bridge','Smith_Machine_Squat','Split_Squat_with_Dumbbells','Standing_Calf_Raises','Standing_Dumbbell_Calf_Raise','Standing_Military_Press','Stiff-Legged_Dumbbell_Deadlift','Straight-Arm_Pulldown','Tricep_Dumbbell_Kickback','Triceps_Pushdown_-_Rope_Attachment','Walking_Treadmill','Wide-Grip_Lat_Pulldown','cat-cow','chin-tucks','cross-body-shoulder-stretch','doorway-chest-stretch','external-rotation-stick','figure-4-glute-stretch','pendulum-swings','prone-ytw','scapular-squeezes','sleeper-stretch','thoracic-rotation','towel-stretch-behind-back','upper-trap-neck-stretch','wall-angels','wall-finger-walks'],'f':['Ab_Roller','Alternate_Incline_Dumbbell_Curl','Arnold_Dumbbell_Press','Barbell_Bench_Press_-_Medium_Grip','Barbell_Curl','Barbell_Deadlift','Barbell_Glute_Bridge','Barbell_Hip_Thrust','Barbell_Incline_Bench_Press_-_Medium_Grip','Barbell_Shrug','Barbell_Squat','Bench_Dips','Bent_Over_Barbell_Row','Bent_Over_Two-Dumbbell_Row','Bodyweight_Squat','Butt_Lift_Bridge','Butterfly','Cable_Crossover','Cable_Crunch','Cable_Seated_Lateral_Raise','Chin-Up','Close-Grip_Barbell_Bench_Press','Concentration_Curls','Dips_-_Chest_Version','Dumbbell_Bench_Press','Dumbbell_Bicep_Curl','Dumbbell_Flyes','Dumbbell_Lunges','Dumbbell_Rear_Lunge','Dumbbell_Shoulder_Press','Dumbbell_Squat','Dumbbell_Step_Ups','EZ-Bar_Skullcrusher','Face_Pull','Flat_Bench_Lying_Leg_Raise','Front_Barbell_Squat','Goblet_Squat','Hammer_Curls','Incline_Dumbbell_Press','Incline_Push-Up','Leg_Extensions','Leg_Press','Leverage_Chest_Press','Lying_Leg_Curls','One-Arm_Dumbbell_Row','Pullups','Push-Ups_-_Close_Triceps_Position','Pushups','Romanian_Deadlift','Scapular_Pull-Up','Seated_Cable_Rows','Seated_Leg_Curl','Side_Lateral_Raise','Single_Leg_Glute_Bridge','Smith_Machine_Squat','Split_Squat_with_Dumbbells','Standing_Calf_Raises','Standing_Dumbbell_Calf_Raise','Standing_Military_Press','Stiff-Legged_Dumbbell_Deadlift','Straight-Arm_Pulldown','Tricep_Dumbbell_Kickback','Triceps_Pushdown_-_Rope_Attachment','Walking_Treadmill','Wide-Grip_Lat_Pulldown','cat-cow','chin-tucks','cross-body-shoulder-stretch','doorway-chest-stretch','external-rotation-stick','figure-4-glute-stretch','pendulum-swings','prone-ytw','scapular-squeezes','sleeper-stretch','thoracic-rotation','towel-stretch-behind-back','upper-trap-neck-stretch','wall-angels','wall-finger-walks']} /*/GPICS*/; // written by tools/gen_gender_pics.py from what exists on disk
  const GENDER_PICS = { m: new Set(GPICS.m), f: new Set(GPICS.f) };
  let IMGSET = null; // null | 'm' | 'f'
  function setImageSet(g) { IMGSET = (g === 'm' || g === 'f') ? g : null; return IMGSET; }
  // v3.0.0: extra-library entries with the same picture name get the chosen demonstrator too
  const gDir = rec => (IMGSET && rec && rec.image && GENDER_PICS[IMGSET].has(rec.image)) ? 'images/exercises-' + IMGSET + '/' + rec.image + '/'
    : (rec && rec.own && rec.image ? 'images/exercises-' + (IMGSET || 'm') + '/' + rec.image + '/' : ''); // v3.3.0: Posture & Stretch pictures exist for the man and the woman only (no original photos), so everyone gets one of the two
  const extOf = rec => gDir(rec) ? '.webp' : '.jpg'; // v2.3.0: gender sets are WebP 480x320 (~4 KB) so 740 more pictures fit under the 24 MB cap
  function genderPicUrls(g) { const set = GENDER_PICS[g]; if (!set) return []; const out = []; set.forEach(n => out.push('images/exercises-' + g + '/' + n + '/0.webp', 'images/exercises-' + g + '/' + n + '/1.webp')); return out; }
  const dirOf = rec => gDir(rec) || (rec.ext ? imgX : img)(rec.image), dirLgOf = rec => gDir(rec) || (rec.ext ? imgX : imgLg)(rec.image);

  const EXERCISES = {
    'barbell-bench-press': {
      id: 'barbell-bench-press', name: 'Barbell Bench Press', muscle: 'chest',
      muscles: ['Chest', 'Triceps', 'Front shoulders'], equipment: 'barbell',
      image: 'Barbell_Bench_Press_-_Medium_Grip',
      cues: [
        'Lie on a flat bench, feet planted, shoulder blades squeezed into the bench.',
        'Take a medium grip so your forearms are roughly vertical when the bar is on your mid-chest.',
        'Lower the bar with control to mid-chest, elbows about 45° from your torso.',
        'Press up and slightly back until your arms lock. Keep your glutes on the bench.',
      ],
      mistakes: ['Flaring the elbows straight out to the sides', 'Bouncing the bar off the chest', 'Lifting the hips off the bench'],
      videos: [],
    },
    'incline-dumbbell-press': {
      id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', muscle: 'chest',
      muscles: ['Upper chest', 'Front shoulders', 'Triceps'], equipment: 'dumbbell',
      image: 'Incline_Dumbbell_Press',
      cues: [
        'Set the bench to a moderate incline (about 30–45°) and plant your feet.',
        'Start with the dumbbells above your upper chest, palms facing forward.',
        'Lower until the bells are about chest height, elbows slightly tucked.',
        'Press up without clanking the bells hard at the top. Keep your back on the bench.',
      ],
      mistakes: ['Setting the bench too steep (it becomes a shoulder press)', 'Letting the dumbbells drift too far forward', 'Bouncing out of the bottom'],
      videos: [],
    },
    'dumbbell-fly': {
      id: 'dumbbell-fly', name: 'Dumbbell Fly', muscle: 'chest',
      muscles: ['Chest'], equipment: 'dumbbell',
      image: 'Dumbbell_Flyes',
      cues: [
        'Lie on a flat bench, dumbbells over your chest with palms facing each other.',
        'Keep a soft bend in your elbows and hold that angle the whole set.',
        'Open your arms in a wide arc until you feel a stretch across the chest.',
        'Sweep the bells back together over your chest, squeezing at the top.',
      ],
      mistakes: ['Straightening the elbows (stresses the shoulders and biceps tendon)', 'Lowering the bells too far past the chest line', 'Turning it into a press by bending and extending the elbows'],
      videos: [],
    },
    'cable-crossover': {
      id: 'cable-crossover', name: 'Cable Crossover', muscle: 'chest',
      muscles: ['Chest', 'Front shoulders'], equipment: 'cable',
      image: 'Cable_Crossover',
      cues: [
        'Set the pulleys high and step forward with a slight lean at the waist.',
        'Keep a soft bend in your elbows and hold that angle.',
        'Open until you feel a chest stretch, then bring the handles together in front of you.',
        'Squeeze your chest at the finish, then return along the same arc.',
      ],
      mistakes: ['Locking the elbows straight', 'Using a jerking torso swing', 'Stopping short of a full stretch or squeeze'],
      videos: [],
    },
    'barbell-curl': {
      id: 'barbell-curl', name: 'Barbell Curl', muscle: 'biceps',
      muscles: ['Biceps', 'Forearms'], equipment: 'barbell',
      image: 'Barbell_Curl',
      cues: [
        'Stand tall, bar in a shoulder-width underhand grip, elbows close to your sides.',
        'Keep your upper arms still and curl the bar up by bending only at the elbows.',
        'Squeeze at the top when the bar is near shoulder height.',
        'Lower slowly back to a straight-arm hang. Don’t swing your torso.',
      ],
      mistakes: ['Swinging the torso or using the hips to lift the bar', 'Letting the elbows drift forward', 'Dropping the bar quickly on the way down'],
      videos: [],
    },
    'hammer-curl': {
      id: 'hammer-curl', name: 'Hammer Curl', muscle: 'biceps',
      muscles: ['Biceps', 'Brachialis', 'Forearms'], equipment: 'dumbbell',
      image: 'Hammer_Curls',
      cues: [
        'Stand tall with a dumbbell in each hand, palms facing your thighs (neutral grip).',
        'Keep your elbows pinned to your sides.',
        'Curl the bells up without rotating your wrists.',
        'Squeeze at the top, then lower under control.',
      ],
      mistakes: ['Turning the palms up (that becomes a regular curl)', 'Swinging the weights', 'Letting the elbows flare or drift forward'],
      videos: [],
    },
    'barbell-row': {
      id: 'barbell-row', name: 'Bent-Over Barbell Row', muscle: 'back',
      muscles: ['Mid-back', 'Lats', 'Biceps', 'Rear shoulders'], equipment: 'barbell',
      image: 'Bent_Over_Barbell_Row',
      cues: [
        'Hinge at the hips with a soft knee bend until your torso is nearly parallel to the floor.',
        'Keep your back flat and grip the bar just outside your legs, palms down.',
        'Row the bar to your lower chest / upper waist, elbows close to your body.',
        'Squeeze your back at the top, then lower the bar with control.',
      ],
      mistakes: ['Rounding the lower back', 'Standing more and more upright as the set goes on', 'Using a jerk to bounce the bar off the floor'],
      videos: [],
    },
    'lat-pulldown': {
      id: 'lat-pulldown', name: 'Wide-Grip Lat Pulldown', muscle: 'back',
      muscles: ['Lats', 'Mid-back', 'Biceps', 'Rear shoulders'], equipment: 'cable',
      image: 'Wide-Grip_Lat_Pulldown',
      cues: [
        'Sit tall, thighs locked under the pads, and take a wide overhand grip.',
        'Lean back slightly and stick your chest up.',
        'Pull the bar to your upper chest by driving your elbows down and back.',
        'Squeeze your lats, then let the bar rise until your arms are straight.',
      ],
      mistakes: ['Pulling the bar behind the neck', 'Using a big torso swing', 'Stopping short of a full stretch at the top'],
      videos: [],
    },
    'seated-cable-row': {
      id: 'seated-cable-row', name: 'Seated Cable Row', muscle: 'back',
      muscles: ['Mid-back', 'Lats', 'Biceps', 'Rear shoulders'], equipment: 'cable',
      image: 'Seated_Cable_Rows',
      cues: [
        'Sit tall with a slight arch, chest up, arms long, and a neutral (V-handle) grip.',
        'Keep your torso still — don’t rock back and forth.',
        'Pull the handle to your stomach, elbows close, squeezing the shoulder blades.',
        'Return until your arms are straight and you feel a stretch in the lats.',
      ],
      mistakes: ['Rocking the torso to move the weight', 'Shrugging the shoulders up to the ears', 'Rounding the upper back'],
      videos: [],
    },
    'one-arm-dumbbell-row': {
      id: 'one-arm-dumbbell-row', name: 'One-Arm Dumbbell Row', muscle: 'back',
      muscles: ['Mid-back', 'Lats', 'Biceps', 'Rear shoulders'], equipment: 'dumbbell',
      image: 'One-Arm_Dumbbell_Row',
      cues: [
        'Place one knee and the same-side hand on a bench, torso roughly parallel to the floor.',
        'Hold the dumbbell with a neutral grip, arm long, back flat.',
        'Row the bell to the side of your hip / lower chest, elbow close.',
        'Squeeze, then lower until the arm is straight. Switch sides.',
      ],
      mistakes: ['Twisting the torso to yank the weight up', 'Rounding the lower back', 'Shrugging instead of rowing with the back'],
      videos: [],
    },
    'pull-up': {
      id: 'pull-up', name: 'Pull-Up', muscle: 'back',
      muscles: ['Lats', 'Biceps', 'Mid-back'], equipment: 'bodyweight',
      image: 'Pullups',
      cues: [
        'Hang from the bar with an overhand grip, a little wider than your shoulders.',
        'Set your shoulders down and back, and keep a slight chest-up position.',
        'Pull until your chin clears the bar (aim for the chest toward the bar).',
        'Lower all the way to a straight-arm hang, under control.',
      ],
      mistakes: ['Kipping or swinging the legs to get up', 'Stopping halfway', 'Shrugging to the ears at the bottom'],
      videos: [],
    },
    'rope-pushdown': {
      id: 'rope-pushdown', name: 'Rope Triceps Pushdown', muscle: 'triceps',
      muscles: ['Triceps'], equipment: 'cable',
      image: 'Triceps_Pushdown_-_Rope_Attachment',
      cues: [
        'Stand tall, elbows pinned to your sides, rope in a neutral grip.',
        'Keep your upper arms still — only the forearms should move.',
        'Push the rope down and slightly apart until your arms are straight.',
        'Squeeze the triceps, then let the rope rise only as far as your elbows stay put.',
      ],
      mistakes: ['Letting the elbows flare or drift forward', 'Leaning over and turning it into a crunch', 'Not finishing with straight arms'],
      videos: [],
    },
    'skullcrusher': {
      id: 'skullcrusher', name: 'EZ-Bar Skull Crusher', muscle: 'triceps',
      muscles: ['Triceps', 'Forearms'], equipment: 'ez-bar',
      image: 'EZ-Bar_Skullcrusher',
      cues: [
        'Lie on a bench and hold an EZ-bar with a close grip, arms straight over your shoulders.',
        'Keep your upper arms still and bend only at the elbows.',
        'Lower the bar toward your forehead or just behind it, under control.',
        'Extend back to a straight-arm lock and squeeze the triceps.',
      ],
      mistakes: ['Flaring the elbows out wide', 'Letting the upper arms drift back and forth', 'Dropping the bar too fast toward the face'],
      videos: [],
    },
    'overhead-rope-extension': {
      id: 'overhead-rope-extension', name: 'Cable Overhead Triceps Extension', muscle: 'triceps',
      muscles: ['Triceps'], equipment: 'cable',
      image: 'Cable_Rope_Overhead_Triceps_Extension',
      cues: [
        'Face away from a low or mid cable, rope held overhead, elbows close to your head.',
        'Keep your upper arms by your ears and your ribs down.',
        'Bend the elbows to lower the rope behind your head until you feel a stretch.',
        'Extend until your arms are straight, without flaring the elbows.',
      ],
      mistakes: ['Flaring the elbows out', 'Arching the lower back to finish the rep', 'Using a short range of motion'],
      videos: [],
    },
    'close-grip-bench': {
      id: 'close-grip-bench', name: 'Close-Grip Bench Press', muscle: 'triceps',
      muscles: ['Triceps', 'Chest', 'Front shoulders'], equipment: 'barbell',
      image: 'Close-Grip_Barbell_Bench_Press',
      cues: [
        'Lie on a flat bench with a grip just inside shoulder width — not so close the wrists crash.',
        'Keep your elbows tucked closer to your sides than on a regular bench.',
        'Lower the bar to the lower chest with control.',
        'Press up until the arms lock, keeping the elbows from flaring.',
      ],
      mistakes: ['Taking a very narrow grip that hurts the wrists', 'Flaring the elbows like a wide bench press', 'Bouncing the bar off the chest'],
      videos: [],
    },
    'tricep-dip': {
      id: 'tricep-dip', name: 'Triceps Dip', muscle: 'triceps',
      muscles: ['Triceps', 'Chest', 'Front shoulders'], equipment: 'bodyweight',
      image: 'Dips_-_Triceps_Version',
      cues: [
        'Support yourself on parallel bars with a tall, nearly upright torso.',
        'Keep the elbows close, not flared wide.',
        'Lower until your upper arms are about parallel to the floor.',
        'Press back to straight arms without shrugging.',
      ],
      mistakes: ['Leaning too far forward (that becomes a chest dip)', 'Dropping too deep if the shoulders feel unstable', 'Flaring the elbows out wide'],
      videos: [],
    },
    'tricep-kickback': {
      id: 'tricep-kickback', name: 'Triceps Kickback', muscle: 'triceps',
      muscles: ['Triceps'], equipment: 'dumbbell',
      image: 'Tricep_Dumbbell_Kickback',
      cues: [
        'Hinge forward with a flat back, upper arm pinned to your side and already parallel to the floor.',
        'Keep that upper arm still — this is only an elbow movement.',
        'Extend the forearm back until the arm is straight and squeeze.',
        'Lower only until the elbow is about 90°, then repeat.',
      ],
      mistakes: ['Swinging the whole arm from the shoulder', 'Using a weight so heavy you can’t lock out', 'Rounding the back'],
      videos: [],
    },
    'incline-dumbbell-curl': {
      id: 'incline-dumbbell-curl', name: 'Incline Dumbbell Curl', muscle: 'biceps',
      muscles: ['Biceps'], equipment: 'dumbbell',
      image: 'Alternate_Incline_Dumbbell_Curl',
      cues: [
        'Sit back on an incline bench with arms hanging straight, palms forward.',
        'Keep your upper arms pointing down and still — don’t swing them forward.',
        'Curl one or both bells up, squeezing at the top.',
        'Lower all the way until the arms hang straight again.',
      ],
      mistakes: ['Letting the elbows come forward', 'Using a short range at the bottom', 'Swinging the torso off the bench'],
      videos: [],
    },
    'concentration-curl': {
      id: 'concentration-curl', name: 'Concentration Curl', muscle: 'biceps',
      muscles: ['Biceps'], equipment: 'dumbbell',
      image: 'Concentration_Curls',
      cues: [
        'Sit and brace the working elbow against the inside of your thigh.',
        'Start with the arm almost straight, palm facing up.',
        'Curl the dumbbell toward your shoulder without swinging the torso.',
        'Squeeze, then lower slowly to a straight arm. Switch sides.',
      ],
      mistakes: ['Leaning back and swinging the weight', 'Not fully straightening at the bottom', 'Moving the elbow off the thigh'],
      videos: [],
    },
    'preacher-curl': {
      id: 'preacher-curl', name: 'Preacher Curl', muscle: 'biceps',
      muscles: ['Biceps'], equipment: 'barbell',
      image: 'Preacher_Curl',
      cues: [
        'Sit with your armpits snug to the top of the pad, arms fully supported.',
        'Take a shoulder-width underhand grip and start with nearly straight arms.',
        'Curl the bar up without lifting your elbows or shoulders off the pad.',
        'Lower slowly to a soft elbow, don’t hyperextend at the bottom.',
      ],
      mistakes: ['Raising the elbows or shoulders off the pad', 'Dropping into a hard lockout that stresses the elbow', 'Using a jerk to start the curl'],
      videos: [],
    },
    'barbell-squat': {
      id: 'barbell-squat', name: 'Barbell Squat', muscle: 'quads',
      muscles: ['Quads', 'Glutes', 'Hamstrings', 'Lower back'], equipment: 'barbell',
      image: 'Barbell_Squat',
      cues: [
        'Bar on the upper back (not the neck), feet about shoulder-width, toes slightly out.',
        'Brace your midsection, keep your chest up, and sit the hips down and a little back.',
        'Go at least to about parallel, knees tracking over the toes.',
        'Drive the floor away and stand up tall without letting the knees cave in.',
      ],
      mistakes: ['Knees caving inward', 'Rounding the lower back', 'Rising onto the toes or shooting the hips up first'],
      videos: [],
    },
    'romanian-deadlift': {
      id: 'romanian-deadlift', name: 'Romanian Deadlift', muscle: 'hamstrings',
      muscles: ['Hamstrings', 'Glutes', 'Lower back'], equipment: 'barbell',
      image: 'Romanian_Deadlift',
      cues: [
        'Stand tall holding the bar at the hips, a slight bend in the knees (keep that bend).',
        'Hinge at the hips and slide the bar down close to your legs.',
        'Lower until you feel a strong hamstring stretch — usually mid-shin, not the floor.',
        'Drive the hips forward to stand up tall, squeezing the glutes. Don’t round your back.',
      ],
      mistakes: ['Rounding the lower back', 'Turning it into a squat by bending the knees a lot', 'Letting the bar drift away from the legs'],
      videos: [],
    },
    'barbell-deadlift': {
      id: 'barbell-deadlift', name: 'Barbell Deadlift', muscle: 'back',
      muscles: ['Hamstrings', 'Glutes', 'Lower back', 'Traps', 'Quads'], equipment: 'barbell',
      image: 'Barbell_Deadlift',
      cues: [
        'Bar over mid-foot, hip-width stance, hands just outside the legs.',
        'Hips down, chest up, back flat, shins close to the bar. Take the slack out of the bar.',
        'Push the floor away and stand up in one piece — the bar stays close to your legs.',
        'Lock out by standing tall (don’t lean back). Return the bar to the floor under control.',
      ],
      mistakes: ['Rounding the back to start the pull', 'Jerking the bar and letting the hips shoot up first', 'Leaning way back at lockout'],
      videos: [],
    },
    'leg-press': {
      id: 'leg-press', name: 'Leg Press', muscle: 'quads',
      muscles: ['Quads', 'Glutes', 'Hamstrings'], equipment: 'machine',
      image: 'Leg_Press',
      cues: [
        'Sit with your back and hips fully against the pad, feet about shoulder-width on the platform.',
        'Unlock the safeties and lower until your knees are at about 90° (or as far as your hips stay down).',
        'Press through mid-foot to almost straight legs — don’t slam into a hard lockout.',
        'Keep your hips and lower back on the pad the whole time.',
      ],
      mistakes: ['Letting the lower back peel off the pad at the bottom', 'Locking the knees hard at the top', 'Placing the feet so low that the knees travel past a comfortable line'],
      videos: [],
    },
    'lying-leg-curl': {
      id: 'lying-leg-curl', name: 'Lying Leg Curl', muscle: 'hamstrings',
      muscles: ['Hamstrings'], equipment: 'machine',
      image: 'Lying_Leg_Curls',
      cues: [
        'Lie face down with the pad just above your heels, hips pressed into the bench.',
        'Curl your heels toward your glutes, keeping the hips down.',
        'Squeeze the hamstrings at the top.',
        'Lower slowly until the legs are almost straight, then repeat.',
      ],
      mistakes: ['Lifting the hips off the pad', 'Using a jerky bounce at the bottom', 'Not reaching a full squeeze at the top'],
      videos: [],
    },
    'leg-extension': {
      id: 'leg-extension', name: 'Leg Extension', muscle: 'quads',
      muscles: ['Quads'], equipment: 'machine',
      image: 'Leg_Extensions',
      cues: [
        'Sit with your back against the pad and the shin pad on the lower shins, not the feet.',
        'Hold the handles and keep your hips down.',
        'Extend your knees until your legs are straight and squeeze the quads.',
        'Lower under control to about 90° without slamming the stack.',
      ],
      mistakes: ['Using momentum and swinging the weight', 'Setting the pad on the feet', 'Lifting the hips off the seat'],
      videos: [],
    },
    'standing-calf-raise': {
      id: 'standing-calf-raise', name: 'Standing Calf Raise', muscle: 'calves',
      muscles: ['Calves'], equipment: 'machine',
      image: 'Standing_Calf_Raises',
      cues: [
        'Stand with the balls of your feet on the platform, a soft but straight knee.',
        'Lower your heels until you feel a stretch in the calves.',
        'Rise as high as you can onto the toes and pause for a second.',
        'Lower slowly. Don’t bounce at the bottom.',
      ],
      mistakes: ['Bouncing out of the stretch', 'Only using a tiny range of motion', 'Bending the knees a lot and turning it into a squat'],
      videos: [],
    },
    'dumbbell-lunge': {
      id: 'dumbbell-lunge', name: 'Dumbbell Lunge', muscle: 'quads',
      muscles: ['Quads', 'Glutes', 'Hamstrings'], equipment: 'dumbbell',
      image: 'Dumbbell_Lunges',
      cues: [
        'Stand tall with a dumbbell in each hand, at your sides.',
        'Step forward and drop the back knee toward the floor, front shin fairly vertical.',
        'Keep the torso upright and the front knee tracking over the mid-foot.',
        'Push through the front heel to stand back up, then switch legs.',
      ],
      mistakes: ['The front knee caving inward', 'Slamming the back knee into the floor', 'Leaning the torso way forward'],
      videos: [],
    },
    'goblet-squat': {
      id: 'goblet-squat', name: 'Goblet Squat', muscle: 'quads',
      muscles: ['Quads', 'Glutes', 'Hamstrings'], equipment: 'dumbbell',
      image: 'Goblet_Squat',
      cues: [
        'Hold a dumbbell or kettlebell at your chest, elbows down, feet shoulder-width.',
        'Sit the hips down between your heels, chest up, elbows inside the knees.',
        'Go as deep as you can with a flat back, knees out.',
        'Stand up tall and squeeze the glutes at the top.',
      ],
      mistakes: ['Letting the chest collapse', 'Knees caving in', 'Rising onto the toes'],
      videos: [],
    },
    'hip-thrust': {
      id: 'hip-thrust', name: 'Barbell Hip Thrust', muscle: 'glutes',
      muscles: ['Glutes', 'Hamstrings'], equipment: 'barbell',
      image: 'Barbell_Hip_Thrust',
      cues: [
        'Upper back on a bench, bar over the hips, feet flat and about shoulder-width.',
        'Chin slightly tucked, ribs down.',
        'Drive through the heels and lift the hips until your body is a straight line from shoulders to knees.',
        'Squeeze the glutes at the top, then lower under control.',
      ],
      mistakes: ['Overarching the lower back at the top', 'Pushing through the toes', 'Stopping short of a full hip lockout'],
      videos: [],
    },
    'overhead-press': {
      id: 'overhead-press', name: 'Standing Overhead Press', muscle: 'shoulders',
      muscles: ['Shoulders', 'Triceps', 'Upper chest'], equipment: 'barbell',
      image: 'Standing_Military_Press',
      cues: [
        'Stand tall, bar at the front of the shoulders, wrists stacked, glutes and abs tight.',
        'Press the bar straight up, slightly back so it finishes over mid-foot.',
        'Move your head back a little to clear the bar, then through as it passes.',
        'Lock out overhead, then lower with control to the shoulders.',
      ],
      mistakes: ['Leaning back and turning it into a bench-like press', 'Flaring the ribs and losing the brace', 'Pressing the bar out in front of you'],
      videos: [],
    },
    'dumbbell-shoulder-press': {
      id: 'dumbbell-shoulder-press', name: 'Dumbbell Shoulder Press', muscle: 'shoulders',
      muscles: ['Shoulders', 'Triceps'], equipment: 'dumbbell',
      image: 'Dumbbell_Shoulder_Press',
      cues: [
        'Sit with your back against the bench, dumbbells at shoulder height, palms forward.',
        'Press the bells up until your arms are straight, without shrugging.',
        'Keep your ribs down and your lower back gently against the pad.',
        'Lower to about ear / shoulder height and repeat.',
      ],
      mistakes: ['Arching the lower back off the bench', 'Clanking the bells together hard at the top', 'Starting with the bells too far out to the sides'],
      videos: [],
    },
    'lateral-raise': {
      id: 'lateral-raise', name: 'Dumbbell Lateral Raise', muscle: 'shoulders',
      muscles: ['Side shoulders'], equipment: 'dumbbell',
      image: 'Side_Lateral_Raise',
      cues: [
        'Stand tall with a light dumbbell in each hand at your sides, a soft elbow bend.',
        'Raise the bells out to the sides until they are about shoulder height.',
        'Think of lifting with your elbows, pinkies slightly up.',
        'Lower slowly. Don’t swing or shrug.',
      ],
      mistakes: ['Using a heavy swing from the hips', 'Shrugging the traps to lift the weight', 'Raising the bells way above the shoulders with bent elbows'],
      videos: [],
    },
    'face-pull': {
      id: 'face-pull', name: 'Face Pull', muscle: 'shoulders',
      muscles: ['Rear shoulders', 'Upper back', 'Rotator cuff'], equipment: 'cable',
      image: 'Face_Pull',
      cues: [
        'Set a rope at about face height and hold the ends with a thumbs-back grip.',
        'Step back so there’s tension with arms long.',
        'Pull the rope toward your face, elbows high, and rotate so your hands finish by your ears.',
        'Squeeze the rear shoulders and upper back, then return with control.',
      ],
      mistakes: ['Turning it into a row by pulling to the chest', 'Using too much weight and swinging', 'Letting the shoulders roll forward'],
      videos: [],
    },
    'rear-delt-raise': {
      id: 'rear-delt-raise', name: 'Seated Rear-Delt Raise', muscle: 'shoulders',
      muscles: ['Rear shoulders', 'Upper back'], equipment: 'dumbbell',
      image: 'Seated_Bent-Over_Rear_Delt_Raise',
      cues: [
        'Sit and hinge forward so your chest is close to your thighs, dumbbells hanging under you.',
        'Keep a soft bend in the elbows and raise the bells out to the sides.',
        'Lead with the elbows and squeeze the rear shoulders at the top.',
        'Lower under control. Don’t yank with the lower back.',
      ],
      mistakes: ['Sitting up and turning it into a regular raise', 'Using a heavy swing', 'Bending the elbows so much it becomes a row'],
      videos: [],
    },
    'cable-crunch': {
      id: 'cable-crunch', name: 'Cable Crunch', muscle: 'abs',
      muscles: ['Abs'], equipment: 'cable',
      image: 'Cable_Crunch',
      cues: [
        'Kneel under a high cable, rope held at the sides of your head.',
        'Crunch your ribs toward your hips — this is a spine-rounding move, not a hip hinge.',
        'Squeeze the abs at the bottom.',
        'Rise with control until the abs are stretched, without yanking with the arms.',
      ],
      mistakes: ['Pulling the rope with the arms instead of crunching', 'Bending at the hips like a sit-up while keeping the back straight', 'Using a huge range and yanking the weight stack'],
      videos: [],
    },
    'hanging-leg-raise': {
      id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscle: 'abs',
      muscles: ['Abs', 'Hip flexors'], equipment: 'bodyweight',
      image: 'Hanging_Leg_Raise',
      cues: [
        'Hang from a bar with a firm grip, shoulders set down, a slight hollow body.',
        'Raise straight (or slightly bent) legs by tilting the pelvis and using the abs.',
        'Aim to bring the legs at least to parallel, higher if you can stay in control.',
        'Lower slowly without swinging.',
      ],
      mistakes: ['Swinging and using momentum', 'Only lifting from the hip flexors with a floppy lower back', 'Dropping the legs on the way down'],
      videos: [],
    },
    'plank': {
      id: 'plank', name: 'Plank', muscle: 'abs',
      muscles: ['Abs', 'Shoulders'], equipment: 'bodyweight',
      image: 'Plank', still: true,
      cues: [
        'Set up on your hands or forearms and toes, body in a straight line from head to heels.',
        'Squeeze the glutes and brace the abs as if ready for a poke to the belly.',
        'Keep the hips from sagging or piking up.',
        'Hold steady breathing; don’t shrug the shoulders to the ears.',
      ],
      mistakes: ['Hips sagging toward the floor', 'Hips piked up in a V', 'Holding your breath or shrugging'],
      videos: [],
    },
    'russian-twist': {
      id: 'russian-twist', name: 'Russian Twist', muscle: 'abs',
      muscles: ['Abs', 'Obliques'], equipment: 'bodyweight',
      image: 'Russian_Twist',
      cues: [
        'Sit, lean back slightly, and lift your feet or keep them lightly on the floor. Make a V with your torso and thighs.',
        'Clasp your hands (or hold a weight) in front of you.',
        'Rotate the torso to one side, then the other, moving from the waist — not just the arms.',
        'Keep the chest open and the movement controlled.',
      ],
      mistakes: ['Only swinging the arms while the torso stays still', 'Rounding into a slouch', 'Going so fast that you lose the squeeze'],
      videos: [],
    },
    'crunch': {
      id: 'crunch', name: 'Crunch', muscle: 'abs',
      muscles: ['Abs'], equipment: 'bodyweight',
      image: 'Crunches',
      cues: [
        'Lie on your back, knees bent, feet flat, hands lightly by your head.',
        'Press your lower back down and lift the shoulders a few inches off the floor.',
        'Don’t yank on your neck — think ribs toward hips.',
        'Lower with control and repeat.',
      ],
      mistakes: ['Pulling the head forward with the hands', 'Sitting all the way up (that’s a sit-up)', 'Using a big heave with the hips'],
      videos: [],
    },
    'farmers-walk': {
      id: 'farmers-walk', name: "Farmer's Walk", muscle: 'forearms',
      muscles: ['Forearms', 'Traps', 'Core', 'Glutes'], equipment: 'dumbbell',
      image: 'Farmers_Walk',
      cues: [
        'Stand tall between two heavy dumbbells or farmer handles and grip them hard.',
        'Stand up by driving through the heels, chest up, shoulders packed down.',
        'Walk with short, quick, even steps. Stay tall — don’t lean to one side.',
        'Set the weights down with a flat back when you finish the distance or time.',
      ],
      mistakes: ['Rounding the back to pick the weights up or put them down', 'Shrugging the shoulders up by the ears', 'Leaning to the stronger side'],
      videos: [],
    },
    'push-up': {
      id: 'push-up', name: 'Push-Up', muscle: 'chest',
      muscles: ['Chest', 'Triceps', 'Front shoulders'], equipment: 'bodyweight',
      image: 'Pushups',
      cues: [
        'Hands under the shoulders (or a little wider), body in a straight line from head to heels.',
        'Lower until your chest is close to the floor, elbows about 45° from your torso.',
        'Press back up without letting the hips sag or pike.',
        'Keep a tight core the whole time.',
      ],
      mistakes: ['Hips sagging', 'Only going down a few inches', 'Flaring the elbows straight out'],
      videos: [],
    },
    'arm-circles': {
      id: 'arm-circles', name: 'Arm Circles', muscle: 'shoulders',
      muscles: ['Shoulders', 'Traps'], equipment: 'bodyweight',
      image: 'Arm_Circles',
      cues: [
        'Stand tall and raise your arms straight out to the sides, level with your shoulders.',
        'Make controlled circles about a foot across.',
        'Breathe normally; keep the shoulders from shrugging up.',
        'Reverse direction halfway through the set.',
      ],
      mistakes: ['Circles so big or fast that the neck tenses', 'Bending the elbows a lot', 'Leaning the torso to swing the arms'],
      videos: [],
    },
    'bodyweight-squat': {
      id: 'bodyweight-squat', name: 'Bodyweight Squat', muscle: 'quads',
      muscles: ['Quads', 'Glutes', 'Hamstrings'], equipment: 'bodyweight',
      image: 'Bodyweight_Squat',
      cues: [
        'Feet about shoulder-width, toes slightly out, chest up.',
        'Sit the hips down and back, knees tracking over the toes.',
        'Go as deep as you can with a flat back and heels down.',
        'Stand up tall. Use this as a warm-up, not a max-effort set.',
      ],
      mistakes: ['Heels lifting', 'Knees caving in', 'Rounding the back as you drop'],
      videos: [],
    },
    'cat-stretch': {
      id: 'cat-stretch', name: 'Cat Stretch', muscle: 'back',
      muscles: ['Lower back', 'Mid-back'], equipment: 'bodyweight',
      image: 'Cat_Stretch',
      cues: [
        'Start on your hands and knees, wrists under shoulders, knees under hips.',
        'Round your spine, tucking the pelvis and letting the head drop (cat).',
        'Then gently lift the chest and tailbone the other way if you are also doing cow.',
        'Move slowly with your breath. Don’t force the end range.',
      ],
      mistakes: ['Dumping all the bend into the neck', 'Rushing through the positions', 'Locking the elbows hard'],
      videos: [],
    },
    'childs-pose': {
      id: 'childs-pose', name: "Child's Pose", muscle: 'back',
      muscles: ['Lower back', 'Glutes', 'Mid-back'], equipment: 'bodyweight',
      image: 'Childs_Pose', still: true,
      cues: [
        'From hands and knees, sit your hips back toward your heels.',
        'Reach the arms forward or rest them by your feet, forehead on the floor.',
        'Breathe into your back and let the shoulders relax.',
        'Skip or pad the knees if they are uncomfortable.',
      ],
      mistakes: ['Forcing the hips to the heels through knee pain', 'Shrugging the shoulders up by the ears', 'Holding the breath'],
      videos: [],
    },
    'worlds-greatest-stretch': {
      id: 'worlds-greatest-stretch', name: "World's Greatest Stretch", muscle: 'hamstrings',
      muscles: ['Hamstrings', 'Hips', 'Quads', 'Calves'], equipment: 'bodyweight',
      image: 'Worlds_Greatest_Stretch',
      cues: [
        'Step into a long lunge, front foot flat, back knee soft or lightly down.',
        'Place the same-side hand or elbow inside the front foot and open the chest.',
        'Then place both hands down and straighten the front leg to stretch the hamstring.',
        'Move slowly. Switch sides.',
      ],
      mistakes: ['Letting the front knee collapse inward', 'Rushing and bouncing', 'Losing balance and twisting the knee'],
      videos: [],
    },
    'hip-circles': {
      id: 'hip-circles', name: 'Standing Hip Circles', muscle: 'hips',
      muscles: ['Hips'], equipment: 'bodyweight',
      image: 'Standing_Hip_Circles',
      cues: [
        'Stand tall on one leg, hold a wall or rack if you need balance.',
        'Lift the free knee to about 90°.',
        'Draw a slow, large circle with the knee, opening the hip.',
        'Reverse direction, then switch legs.',
      ],
      mistakes: ['Leaning the torso to fake a bigger circle', 'Moving so fast you lose balance', 'Hunching the shoulders'],
      videos: [],
    },
    'mountain-climbers': {
      id: 'mountain-climbers', name: 'Mountain Climbers', muscle: 'quads',
      muscles: ['Quads', 'Core', 'Shoulders'], equipment: 'bodyweight',
      image: 'Mountain_Climbers',
      cues: [
        'Start in a strong push-up position, hands under the shoulders.',
        'Drive one knee toward the chest, then quickly switch legs.',
        'Keep the hips from bouncing way up, and the shoulders steady.',
        'Breathe; this is a controlled march, not a sloppy scramble.',
      ],
      mistakes: ['Letting the hips pike or sag', 'Bouncing the hands', 'Reaching the feet way off to the sides'],
      videos: [],
    },
    'band-pull-apart': {
      id: 'band-pull-apart', name: 'Band Pull-Apart', muscle: 'shoulders',
      muscles: ['Rear shoulders', 'Upper back', 'Traps'], equipment: 'band',
      image: 'Band_Pull_Apart',
      cues: [
        'Hold a light band at arm’s length in front of your chest, arms almost straight.',
        'Pull the band apart until it reaches your chest, hands out to the sides.',
        'Squeeze the shoulder blades and rear shoulders, elbows soft but not bent a lot.',
        'Return under control. Don’t shrug.',
      ],
      mistakes: ['Bending the elbows into a row', 'Shrugging the shoulders up', 'Using a band so heavy you can’t reach the chest'],
      videos: [],
    },
    'scapular-pull-up': {
      id: 'scapular-pull-up', name: 'Scapular Pull-Up', muscle: 'back',
      muscles: ['Traps', 'Lats', 'Mid-back'], equipment: 'bodyweight',
      image: 'Scapular_Pull-Up',
      cues: [
        'Hang from a bar with straight arms and a relaxed (slightly shrugged) start.',
        'Without bending the elbows, pull the shoulder blades down and together to lift your body an inch or two.',
        'Pause, then return to a full hang.',
        'Think “pockets” with the shoulders, not a regular pull-up.',
      ],
      mistakes: ['Bending the elbows and turning it into a pull-up', 'Swinging', 'Only moving the neck and not the shoulder blades'],
      videos: [],
    },
    'back-extension': {
      id: 'back-extension', name: 'Back Extension', muscle: 'back',
      muscles: ['Lower back', 'Glutes', 'Hamstrings'], equipment: 'machine',
      image: 'Hyperextensions_Back_Extensions',
      cues: [
        'Set the pad at the hips, ankles hooked, body in a straight line to start.',
        'Hinge forward at the waist with a flat back until you feel a stretch.',
        'Raise back to a straight line — don’t arch hard past neutral.',
        'Squeeze the glutes at the top. Cross the arms or hold a plate at the chest if you add load.',
      ],
      mistakes: ['Hyperextending and cranking the lower back at the top', 'Rounding the spine on the way down', 'Using a bounce'],
      videos: [],
    },
    'hip-flexor-stretch': {
      id: 'hip-flexor-stretch', name: 'Kneeling Hip-Flexor Stretch', muscle: 'hips',
      muscles: ['Hips', 'Quads'], equipment: 'bodyweight',
      image: 'Kneeling_Hip_Flexor',
      cues: [
        'Kneel on one knee, the other foot forward, torso tall.',
        'Gently shift the hips forward until you feel a stretch in the front of the back hip.',
        'Keep the ribs down — don’t arch the lower back hard.',
        'Hold and breathe, then switch sides.',
      ],
      mistakes: ['Overarching the lower back', 'Lunging so far the front knee is painful', 'Holding the breath'],
      videos: [],
    },
    'single-leg-glute-bridge': {
      id: 'single-leg-glute-bridge', name: 'Single-Leg Glute Bridge', muscle: 'glutes',
      muscles: ['Glutes', 'Hamstrings'], equipment: 'bodyweight',
      image: 'Single_Leg_Glute_Bridge',
      cues: [
        'Lie on your back, one foot flat, the other knee pulled toward the chest (or leg raised).',
        'Drive through the heel and lift the hips until the body is a straight line from shoulder to knee.',
        'Squeeze the glute at the top without over-arching.',
        'Lower with control and finish the set before switching sides.',
      ],
      mistakes: ['Pushing through the toes', 'Twisting the hips to the weaker side', 'Overarching the lower back'],
      videos: [],
    },
    'easy-cardio': {
      id: 'easy-cardio', name: 'Easy cardio (5 min)', muscle: 'cardio',
      muscles: ['Cardio / general warm-up'], equipment: 'machine',
      image: 'Walking_Treadmill',
      cues: [
        'Use a treadmill, bike, rower, or a brisk walk — whatever is handy.',
        'Go easy, just enough to raise your heart rate and warm the joints.',
        'Breathe through the nose if you can; you should still be able to talk.',
        'Five minutes is enough. Then do the specific warm-up moves.',
      ],
      mistakes: ['Going so hard that the workout already feels started', 'Skipping this when you feel cold or stiff', 'Jumping straight into heavy sets'],
      videos: [],
    },
  };

  // PILLAR 4 (v1.0.0): exercise detail data. [number of primary muscles (from the start of `muscles`), 3 concise form cues]
  const DETAIL = {
    'barbell-bench-press': [1, 'Shoulder blades squeezed, feet planted', 'Lower to mid-chest, elbows ~45°', 'Press up and slightly back, glutes stay down'],
    'incline-dumbbell-press': [1, 'Bench at 30–45°, back flat', 'Lower to upper-chest height, elbows slightly in', 'Press up without clanking the bells'],
    'dumbbell-fly': [1, 'Soft bend in the elbows, locked in', 'Open wide until a chest stretch', 'Hug a big tree back to the top'],
    'cable-crossover': [1, 'Staggered stance, slight forward lean', 'Sweep the handles down and together', 'Squeeze the chest, return slowly'],
    'barbell-curl': [1, 'Elbows pinned to your sides', 'Curl without swinging the hips', 'Lower slowly to full arm length'],
    'hammer-curl': [1, 'Palms face each other the whole time', 'Elbows stay by your sides', 'Control the way down'],
    'barbell-row': [2, 'Hinge to ~45°, flat back', 'Pull the bar to your lower ribs', 'Squeeze shoulder blades, lower with control'],
    'lat-pulldown': [1, 'Thighs locked under the pads', 'Pull the bar to your upper chest', 'Lead with the elbows, no leaning back'],
    'seated-cable-row': [2, 'Sit tall, slight knee bend', 'Pull the handle to your belly', 'Squeeze the shoulder blades, then reach'],
    'one-arm-dumbbell-row': [2, 'Hand and knee on the bench, back flat', 'Pull the bell toward your hip', 'Don’t twist the torso open'],
    'pull-up': [1, 'Start from a dead hang', 'Pull your chest toward the bar', 'Lower all the way, no kipping'],
    'rope-pushdown': [1, 'Elbows tucked at your sides', 'Push down and split the rope', 'Only the forearms move'],
    'skullcrusher': [1, 'Upper arms angled slightly back', 'Lower the bar toward your forehead', 'Extend without flaring the elbows'],
    'overhead-rope-extension': [1, 'Elbows high and close to your head', 'Lower behind the head for a stretch', 'Extend fully, keep ribs down'],
    'close-grip-bench': [1, 'Grip about shoulder width', 'Elbows tucked close to the body', 'Touch low chest, press to lockout'],
    'tricep-dip': [1, 'Shoulders down, chest up', 'Lower until elbows reach ~90°', 'Press up without shrugging'],
    'tricep-kickback': [1, 'Hinge forward, upper arm parallel to floor', 'Straighten the arm behind you', 'Pause, then lower with control'],
    'incline-dumbbell-curl': [1, 'Lie back, arms hang straight down', 'Curl without moving the elbows forward', 'Lower to a full stretch'],
    'concentration-curl': [1, 'Elbow braced on the inner thigh', 'Curl up and squeeze at the top', 'Lower slowly to straight'],
    'preacher-curl': [1, 'Armpits snug on the pad', 'Curl up without lifting the elbows', 'Stop just short of lockout at the bottom'],
    'barbell-squat': [2, 'Brace hard, bar on upper back', 'Sit down between your heels, knees track toes', 'Drive up, chest stays up'],
    'romanian-deadlift': [2, 'Soft knees, push the hips back', 'Bar slides down the thighs, back flat', 'Stand tall by squeezing the glutes'],
    'barbell-deadlift': [3, 'Bar over mid-foot, flat back', 'Push the floor away, bar close', 'Lock out with hips, don’t lean back'],
    'leg-press': [2, 'Feet shoulder width on the platform', 'Lower until knees are near 90°', 'Press without locking the knees'],
    'lying-leg-curl': [1, 'Hips pressed into the pad', 'Curl heels toward your glutes', 'Lower slowly, no swinging'],
    'leg-extension': [1, 'Knees lined up with the machine pivot', 'Extend until legs are straight', 'Squeeze, then lower slowly'],
    'standing-calf-raise': [1, 'Balls of feet on the edge', 'Rise as high as you can, pause', 'Lower to a deep heel stretch'],
    'dumbbell-lunge': [2, 'Long step, torso upright', 'Drop the back knee toward the floor', 'Push through the front heel'],
    'goblet-squat': [2, 'Hold the bell at your chest', 'Sit between your knees, heels down', 'Stand up tall, elbows inside knees'],
    'hip-thrust': [1, 'Upper back on the bench, bar on hips', 'Drive hips up to a straight line', 'Chin tucked, squeeze the glutes'],
    'overhead-press': [1, 'Squeeze glutes, brace the core', 'Press straight up past your face', 'Head through at lockout'],
    'dumbbell-shoulder-press': [1, 'Bells at shoulder height, core tight', 'Press up and slightly in', 'Lower to ear level with control'],
    'lateral-raise': [1, 'Slight bend in the elbows', 'Raise out to shoulder height', 'Lead with elbows, no shrugging'],
    'face-pull': [1, 'Rope at upper-chest to face height', 'Pull toward your eyes, hands apart', 'Finish with thumbs pointing back'],
    'rear-delt-raise': [1, 'Chest on thighs, flat back', 'Raise the arms out wide', 'Squeeze the rear shoulders, lower slowly'],
    'cable-crunch': [1, 'Kneel, rope beside your head', 'Curl the ribs toward the hips', 'Hips stay still, exhale hard'],
    'hanging-leg-raise': [1, 'Dead hang, no swinging', 'Lift legs by curling the pelvis', 'Lower slowly'],
    'plank': [1, 'Elbows under shoulders', 'Straight line head to heels', 'Brace and squeeze the glutes'],
    'russian-twist': [1, 'Lean back, chest up', 'Rotate the shoulders side to side', 'Move slowly, keep the core braced'],
    'crunch': [1, 'Knees bent, lower back down', 'Curl the shoulders off the floor', 'Exhale at the top, no neck pulling'],
    'farmers-walk': [2, 'Heavy bells, shoulders back', 'Short quick steps, stand tall', 'Grip hard, don’t let them swing'],
    'push-up': [1, 'Hands just wider than shoulders', 'Body in a straight line', 'Chest to the floor, elbows ~45°'],
    'arm-circles': [1, 'Arms straight out to the sides', 'Small circles, growing bigger', 'Switch direction halfway'],
    'bodyweight-squat': [2, 'Feet shoulder width', 'Sit hips back and down', 'Knees track the toes'],
    'cat-stretch': [1, 'Hands under shoulders, knees under hips', 'Round the back up, then arch', 'Move slowly with your breath'],
    'childs-pose': [1, 'Sit hips back toward the heels', 'Reach the arms forward', 'Breathe slowly and relax'],
    'worlds-greatest-stretch': [1, 'Deep lunge, hand inside the front foot', 'Rotate and reach to the ceiling', 'Switch sides, move slowly'],
    'hip-circles': [1, 'Hands on hips, feet planted', 'Draw big slow circles with the hips', 'Switch direction halfway'],
    'mountain-climbers': [1, 'Strong plank, hands under shoulders', 'Drive knees toward the chest', 'Keep the hips level'],
    'band-pull-apart': [1, 'Arms straight at shoulder height', 'Pull the band apart to your chest', 'Squeeze shoulder blades, return slowly'],
    'scapular-pull-up': [1, 'Dead hang, arms straight', 'Pull the shoulder blades down', 'Small range, pause, then relax'],
    'back-extension': [1, 'Hips just over the pad', 'Lower with a flat back', 'Rise to a straight line, not past it'],
    'hip-flexor-stretch': [1, 'Half-kneel, torso tall', 'Shift the hips forward gently', 'Keep the ribs down'],
    'single-leg-glute-bridge': [1, 'One foot flat, other leg up', 'Drive through the heel', 'Hips level, squeeze at the top'],
    'easy-cardio': [1, 'Any machine or a brisk walk', 'Easy pace, you can still talk', 'Five minutes is plenty'],
  };
  /** PILLAR 4: { primary: [...], secondary: [...], equipment, cues3: [3 short cues] } for the exercise detail sheet */
  function exerciseDetail(id) {
    const e = EXERCISES[id]; if (!e) return null;
    const d = DETAIL[id] || [1].concat((e.cues || []).slice(0, 3));
    const mus = e.muscles || [], n = Math.max(1, Math.min(mus.length, d[0] || 1));
    return { primary: mus.slice(0, n), secondary: mus.slice(n), equipment: e.equipment || '', cues3: d.slice(1, 4) };
  }

  // =====================================================================================
  // v2.0.0: 43 more exercises (machines, home + gym staples; pictures: free-exercise-db, public domain),
  // library metadata (level, compound/isolation, rep range), alternatives, ready programs + a local program generator.
  // =====================================================================================
  const X = (id, name, muscle, equipment, muscles, image, cues, mistakes) => ({ id, name, muscle, muscles, equipment, image, cues, mistakes, videos: [] });
  Object.assign(EXERCISES, {
    'dumbbell-bench-press': X('dumbbell-bench-press', 'Dumbbell Bench Press', 'chest', 'dumbbell', ['Chest', 'Triceps', 'Front shoulders'], 'Dumbbell_Bench_Press',
      ['Lie flat, feet planted, dumbbells at chest level with palms facing forward.', 'Squeeze the shoulder blades together and keep them pinned.', 'Press up until the arms are straight, bells close but not clanking.', 'Lower slowly until the bells are level with your chest.'],
      ['Flaring the elbows straight out', 'Dropping the bells too fast at the bottom', 'Lifting the hips off the bench']),
    'incline-barbell-bench': X('incline-barbell-bench', 'Incline Barbell Bench Press', 'chest', 'barbell', ['Upper chest', 'Front shoulders', 'Triceps'], 'Barbell_Incline_Bench_Press_-_Medium_Grip',
      ['Set the bench to about 30°, eyes under the bar.', 'Grip a little wider than shoulders, shoulder blades back and down.', 'Lower the bar to the upper chest with control.', 'Press up and slightly back to lockout.'],
      ['Bench too steep (turns into a shoulder press)', 'Bouncing the bar off the chest', 'Elbows flared to 90°']),
    'decline-bench-press': X('decline-bench-press', 'Decline Bench Press', 'chest', 'barbell', ['Lower chest', 'Triceps', 'Front shoulders'], 'Decline_Barbell_Bench_Press',
      ['Hook your feet in and lie back on the decline bench.', 'Unrack with straight arms over the lower chest.', 'Lower the bar to the lower chest, elbows about 45°.', 'Press back up to lockout. Use a spotter for heavy sets.'],
      ['Unracking without a spotter on heavy sets', 'Letting the bar drift toward the neck', 'Bouncing at the bottom']),
    'machine-chest-press': X('machine-chest-press', 'Machine Chest Press', 'chest', 'machine', ['Chest', 'Triceps', 'Front shoulders'], 'Leverage_Chest_Press',
      ['Set the seat so the handles line up with mid-chest.', 'Back flat on the pad, shoulder blades back.', 'Press the handles forward until the arms are nearly straight.', 'Return slowly until you feel a chest stretch.'],
      ['Seat too low or too high', 'Shoulders rolling forward off the pad', 'Letting the stack slam between reps']),
    'pec-deck': X('pec-deck', 'Pec Deck (Machine Fly)', 'chest', 'machine', ['Chest', 'Front shoulders'], 'Butterfly',
      ['Seat height so the handles are at chest level.', 'Soft bend in the elbows, chest up.', 'Squeeze the handles together in front of you.', 'Open slowly until you feel a stretch, no further.'],
      ['Going so wide the shoulders hurt', 'Using momentum to swing the arms', 'Shrugging the shoulders up']),
    'chest-dip': X('chest-dip', 'Chest Dip', 'chest', 'bodyweight', ['Lower chest', 'Triceps', 'Front shoulders'], 'Dips_-_Chest_Version',
      ['Grip the bars, arms straight, lean the torso forward.', 'Lower until the upper arms are about parallel to the floor.', 'Keep the elbows slightly out and the shoulders down.', 'Press back up without locking hard.'],
      ['Going so deep the shoulders hurt', 'Shrugging the shoulders to the ears', 'Swinging the legs']),
    'incline-push-up': X('incline-push-up', 'Incline Push-Up', 'chest', 'bodyweight', ['Chest', 'Triceps', 'Front shoulders'], 'Incline_Push-Up',
      ['Hands on a bench or sturdy box, a bit wider than shoulders.', 'Body straight from head to heels.', 'Lower the chest to the edge, elbows about 45°.', 'Push back up to straight arms.'],
      ['Sagging hips', 'Head poking forward', 'Half reps']),
    'dumbbell-floor-press': X('dumbbell-floor-press', 'Dumbbell Floor Press', 'chest', 'dumbbell', ['Chest', 'Triceps'], 'Dumbbell_Floor_Press',
      ['Lie on the floor, knees bent, dumbbells over the chest.', 'Lower until the upper arms touch the floor lightly.', 'Pause, then press back up.', 'Keep the wrists stacked over the elbows.'],
      ['Slamming the elbows into the floor', 'Flaring the elbows wide', 'Arching off the floor']),
    'smith-machine-squat': X('smith-machine-squat', 'Smith Machine Squat', 'quads', 'machine', ['Quads', 'Glutes', 'Hamstrings'], 'Smith_Machine_Squat',
      ['Bar on the upper back, feet slightly in front of the bar.', 'Unhook and brace your core.', 'Sit down until the thighs are about parallel.', 'Drive up through the whole foot and re-hook at the top.'],
      ['Feet directly under the bar (knee strain)', 'Knees caving in', 'Forgetting to re-hook the safety']),
    'hack-squat': X('hack-squat', 'Hack Squat', 'quads', 'machine', ['Quads', 'Glutes'], 'Hack_Squat',
      ['Back flat on the pad, feet shoulder width on the platform.', 'Release the safeties and lower under control.', 'Go as deep as you can with the heels down.', 'Press up without locking the knees hard.'],
      ['Heels lifting', 'Knees caving in', 'Bouncing out of the bottom']),
    'seated-leg-curl': X('seated-leg-curl', 'Seated Leg Curl', 'hamstrings', 'machine', ['Hamstrings'], 'Seated_Leg_Curl',
      ['Knees lined up with the machine pivot, thigh pad snug.', 'Curl the pad down and back as far as you can.', 'Squeeze for a moment at the bottom.', 'Return slowly to straight legs.'],
      ['Lifting the hips off the seat', 'Letting the weight yank the legs up', 'Short range']),
    'front-squat': X('front-squat', 'Front Squat', 'quads', 'barbell', ['Quads', 'Glutes', 'Abs'], 'Front_Barbell_Squat',
      ['Bar on the front of the shoulders, elbows high.', 'Brace and keep the chest up.', 'Sit straight down between the heels.', 'Drive up keeping the elbows high.'],
      ['Elbows dropping (bar rolls forward)', 'Rounding the upper back', 'Heels lifting']),
    'bulgarian-split-squat': X('bulgarian-split-squat', 'Bulgarian Split Squat', 'quads', 'dumbbell', ['Quads', 'Glutes', 'Hamstrings'], 'Split_Squat_with_Dumbbells',
      ['Rear foot on a bench, front foot a long step ahead.', 'Hold dumbbells at your sides, torso upright.', 'Lower the back knee toward the floor.', 'Drive up through the front heel; finish all reps, then switch.'],
      ['Front foot too close to the bench', 'Front knee caving in', 'Pushing off the back foot']),
    'dumbbell-step-up': X('dumbbell-step-up', 'Dumbbell Step-Up', 'quads', 'dumbbell', ['Quads', 'Glutes'], 'Dumbbell_Step_Ups',
      ['Box or bench at about knee height.', 'Place the whole foot on the box.', 'Stand up by pushing through the top heel.', 'Step down slowly with control.'],
      ['Pushing off the bottom foot', 'Box too high', 'Knee caving in']),
    'walking-lunge': X('walking-lunge', 'Walking Lunge', 'quads', 'bodyweight', ['Quads', 'Glutes', 'Hamstrings'], 'Bodyweight_Walking_Lunge',
      ['Stand tall and take a long step forward.', 'Lower the back knee toward the floor.', 'Push through the front heel and step through.', 'Keep the torso upright the whole way.'],
      ['Short steps (knee over toes strain)', 'Leaning forward', 'Knee crashing into the floor']),
    'seated-calf-raise': X('seated-calf-raise', 'Seated Calf Raise', 'calves', 'machine', ['Calves'], 'Seated_Calf_Raise',
      ['Balls of the feet on the platform, pad on the lower thighs.', 'Lower the heels for a deep stretch.', 'Rise as high as you can and pause.', 'Lower slowly.'],
      ['Bouncing', 'Tiny range of motion', 'Rushing the reps']),
    'hip-abduction': X('hip-abduction', 'Hip Abduction Machine', 'glutes', 'machine', ['Glutes', 'Hips'], 'Thigh_Abductor',
      ['Sit tall, pads on the outside of the knees.', 'Push the knees out as far as you can.', 'Pause and squeeze.', 'Return slowly without letting the stack touch.'],
      ['Swinging the torso', 'Letting the weight slam', 'Too heavy for full range']),
    'hip-adduction': X('hip-adduction', 'Hip Adduction Machine', 'quads', 'machine', ['Adductors', 'Hips'], 'Thigh_Adductor',
      ['Sit tall, pads on the inside of the knees.', 'Squeeze the legs together.', 'Pause, then open slowly.', 'Stay in a comfortable stretch.'],
      ['Opening too wide', 'Using momentum', 'Leaning forward']),
    'barbell-glute-bridge': X('barbell-glute-bridge', 'Barbell Glute Bridge', 'glutes', 'barbell', ['Glutes', 'Hamstrings'], 'Barbell_Glute_Bridge',
      ['Lie on the floor, bar over the hips (use a pad).', 'Feet flat, about hip width.', 'Drive the hips up until the body is straight from shoulders to knees.', 'Squeeze the glutes, then lower slowly.'],
      ['Overarching the lower back', 'Pushing through the toes', 'Rushing the top']),
    'kettlebell-swing': X('kettlebell-swing', 'Kettlebell Swing', 'glutes', 'kettlebell', ['Glutes', 'Hamstrings', 'Lower back'], 'One-Arm_Kettlebell_Swings',
      ['Feet a bit wider than shoulders, bell in front of you.', 'Hike the bell back between the legs with a flat back.', 'Snap the hips forward to float the bell to chest height.', 'Let it fall back and repeat; arms just guide it.'],
      ['Squatting instead of hinging', 'Lifting with the arms', 'Rounding the back']),
    'stiff-leg-dumbbell-deadlift': X('stiff-leg-dumbbell-deadlift', 'Dumbbell Romanian Deadlift', 'hamstrings', 'dumbbell', ['Hamstrings', 'Glutes', 'Lower back'], 'Stiff-Legged_Dumbbell_Deadlift',
      ['Hold dumbbells in front of the thighs, soft knees.', 'Push the hips back, bells slide down the legs.', 'Stop when you feel a hamstring stretch, back flat.', 'Stand tall by squeezing the glutes.'],
      ['Rounding the back', 'Bending the knees into a squat', 'Bells drifting away from the legs']),
    'sumo-deadlift': X('sumo-deadlift', 'Sumo Deadlift', 'glutes', 'barbell', ['Glutes', 'Quads', 'Hamstrings', 'Lower back'], 'Sumo_Deadlift',
      ['Wide stance, toes out, bar over mid-foot.', 'Grip inside the knees, chest up, back flat.', 'Push the floor apart and stand up.', 'Lock out with the hips, then lower with control.'],
      ['Hips shooting up first', 'Knees caving in', 'Rounding the back']),
    'ez-bar-curl': X('ez-bar-curl', 'EZ-Bar Curl', 'biceps', 'ez-bar', ['Biceps', 'Forearms'], 'EZ-Bar_Curl',
      ['Grip the angled part of the bar, elbows at your sides.', 'Curl up without swinging.', 'Squeeze at the top.', 'Lower slowly to straight arms.'],
      ['Swinging the hips', 'Elbows drifting forward', 'Half reps']),
    'dumbbell-curl': X('dumbbell-curl', 'Dumbbell Curl', 'biceps', 'dumbbell', ['Biceps', 'Forearms'], 'Dumbbell_Bicep_Curl',
      ['Stand tall, dumbbells at your sides, palms forward.', 'Curl up keeping the elbows still.', 'Squeeze at the top.', 'Lower slowly all the way.'],
      ['Swinging the body', 'Elbows moving forward', 'Dropping the weight fast']),
    'cable-rope-hammer-curl': X('cable-rope-hammer-curl', 'Cable Rope Hammer Curl', 'biceps', 'cable', ['Biceps', 'Brachialis', 'Forearms'], 'Cable_Hammer_Curls_-_Rope_Attachment',
      ['Rope on the low pulley, palms facing each other.', 'Elbows pinned to the sides.', 'Curl the rope toward the shoulders.', 'Lower slowly.'],
      ['Leaning back', 'Elbows flaring', 'Using momentum']),
    'overhead-dumbbell-extension': X('overhead-dumbbell-extension', 'Overhead Dumbbell Extension', 'triceps', 'dumbbell', ['Triceps'], 'Standing_Dumbbell_Triceps_Extension',
      ['Hold one dumbbell overhead with both hands.', 'Keep the elbows close to the head.', 'Lower behind the head for a stretch.', 'Extend back to straight arms.'],
      ['Elbows flaring wide', 'Arching the lower back', 'Short range']),
    'machine-tricep-extension': X('machine-tricep-extension', 'Machine Triceps Extension', 'triceps', 'machine', ['Triceps'], 'Machine_Triceps_Extension',
      ['Seat so the elbows line up with the pivot.', 'Upper arms flat on the pad.', 'Extend to straight arms and squeeze.', 'Return slowly.'],
      ['Elbows lifting off the pad', 'Using the shoulders', 'Letting the stack slam']),
    'arnold-press': X('arnold-press', 'Arnold Press', 'shoulders', 'dumbbell', ['Shoulders', 'Triceps'], 'Arnold_Dumbbell_Press',
      ['Sit tall, dumbbells at chin height, palms facing you.', 'Press up while turning the palms forward.', 'Finish with straight arms overhead.', 'Reverse the turn on the way down.'],
      ['Arching the lower back', 'Rushing the rotation', 'Going too heavy']),
    'machine-shoulder-press': X('machine-shoulder-press', 'Machine Shoulder Press', 'shoulders', 'machine', ['Shoulders', 'Triceps'], 'Machine_Shoulder_Military_Press',
      ['Seat so the handles start at shoulder height.', 'Back on the pad, core tight.', 'Press up until the arms are nearly straight.', 'Lower slowly to shoulder height.'],
      ['Seat too low', 'Arching off the pad', 'Shrugging']),
    'cable-lateral-raise': X('cable-lateral-raise', 'Cable Lateral Raise', 'shoulders', 'cable', ['Side shoulders'], 'Cable_Seated_Lateral_Raise',
      ['Handle on the low pulley, cable across the body.', 'Slight bend in the elbow.', 'Raise the arm out to shoulder height.', 'Lower slowly; finish the set, then switch.'],
      ['Shrugging', 'Swinging the torso', 'Raising above shoulder height']),
    'barbell-shrug': X('barbell-shrug', 'Barbell Shrug', 'back', 'barbell', ['Traps'], 'Barbell_Shrug',
      ['Hold the bar at arm’s length, shoulder-width grip.', 'Shrug the shoulders straight up toward the ears.', 'Pause at the top.', 'Lower slowly.'],
      ['Rolling the shoulders', 'Bending the elbows', 'Bouncing']),
    'dumbbell-shrug': X('dumbbell-shrug', 'Dumbbell Shrug', 'back', 'dumbbell', ['Traps'], 'Dumbbell_Shrug',
      ['Dumbbells at your sides, arms straight.', 'Shrug straight up.', 'Pause and squeeze.', 'Lower slowly.'],
      ['Rolling the shoulders', 'Using the arms', 'Short range']),
    'chin-up': X('chin-up', 'Chin-Up', 'back', 'bodyweight', ['Lats', 'Biceps', 'Mid-back'], 'Chin-Up',
      ['Underhand grip, about shoulder width, dead hang.', 'Pull your chest toward the bar.', 'Chin over the bar.', 'Lower all the way with control.'],
      ['Kipping', 'Half reps', 'Shrugging at the top']),
    't-bar-row': X('t-bar-row', 'T-Bar Row', 'back', 'barbell', ['Mid-back', 'Lats', 'Biceps', 'Rear shoulders'], 'T-Bar_Row_with_Handle',
      ['Straddle the bar, hinge to about 45°, back flat.', 'Pull the handle to your chest.', 'Squeeze the shoulder blades.', 'Lower with control.'],
      ['Rounding the back', 'Standing up too tall', 'Jerking the weight']),
    'straight-arm-pulldown': X('straight-arm-pulldown', 'Straight-Arm Pulldown', 'back', 'cable', ['Lats'], 'Straight-Arm_Pulldown',
      ['Bar on the high pulley, arms straight.', 'Slight hinge, core tight.', 'Sweep the bar down to the thighs.', 'Return slowly overhead.'],
      ['Bending the elbows', 'Leaning back', 'Shrugging']),
    'inverted-row': X('inverted-row', 'Inverted Row', 'back', 'bodyweight', ['Mid-back', 'Lats', 'Biceps'], 'Inverted_Row',
      ['Hang under a bar or rings, body straight.', 'Pull the chest to the bar.', 'Squeeze the shoulder blades.', 'Lower slowly; bend the knees to make it easier.'],
      ['Hips sagging', 'Half reps', 'Shrugging']),
    'two-dumbbell-row': X('two-dumbbell-row', 'Bent-Over Dumbbell Row', 'back', 'dumbbell', ['Mid-back', 'Lats', 'Biceps', 'Rear shoulders'], 'Bent_Over_Two-Dumbbell_Row',
      ['Hinge to about 45°, back flat, dumbbells hanging.', 'Row both bells to the lower ribs.', 'Squeeze the shoulder blades.', 'Lower slowly.'],
      ['Rounding the back', 'Standing up during the rep', 'Jerking the weights']),
    'machine-row': X('machine-row', 'Machine Row', 'back', 'machine', ['Mid-back', 'Lats', 'Biceps'], 'Leverage_Iso_Row',
      ['Chest on the pad, handles at arm’s length.', 'Pull the handles back, elbows close.', 'Squeeze the shoulder blades.', 'Return slowly.'],
      ['Chest leaving the pad', 'Shrugging', 'Short range']),
    'wrist-curl': X('wrist-curl', 'Wrist Curl', 'forearms', 'barbell', ['Forearms'], 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
      ['Forearms on a bench, palms up, wrists over the edge.', 'Let the bar roll down to the fingers.', 'Curl the wrists up as high as you can.', 'Lower slowly.'],
      ['Lifting the forearms', 'Going too heavy', 'Bouncing']),
    'reverse-wrist-curl': X('reverse-wrist-curl', 'Reverse Wrist Curl', 'forearms', 'barbell', ['Forearms'], 'Palms-Down_Wrist_Curl_Over_A_Bench',
      ['Forearms on a bench, palms down.', 'Lower the bar with the wrists.', 'Raise the back of the hands up.', 'Use a light weight and go slowly.'],
      ['Going too heavy', 'Moving the elbows', 'Jerky reps']),
    'ab-wheel': X('ab-wheel', 'Ab Wheel Rollout', 'abs', 'other', ['Abs', 'Lats'], 'Ab_Roller',
      ['Kneel, hands on the wheel under the shoulders.', 'Brace and tuck the hips slightly.', 'Roll forward as far as you can with a flat back.', 'Pull back with the abs.'],
      ['Sagging lower back', 'Going too far too soon', 'Bending at the hips to return']),
    'side-plank': X('side-plank', 'Side Plank', 'abs', 'bodyweight', ['Obliques', 'Abs', 'Glutes'], 'Side_Bridge',
      ['Elbow under the shoulder, legs stacked.', 'Lift the hips into a straight line.', 'Hold and breathe.', 'Switch sides.'],
      ['Hips sagging', 'Rolling forward', 'Holding the breath']),
    'lying-leg-raise': X('lying-leg-raise', 'Lying Leg Raise', 'abs', 'bodyweight', ['Abs', 'Hip flexors'], 'Flat_Bench_Lying_Leg_Raise',
      ['Lie flat, hands under the hips or holding the bench.', 'Legs straight, lower back pressed down.', 'Raise the legs to vertical.', 'Lower slowly without arching.'],
      ['Arching the lower back', 'Swinging the legs', 'Dropping fast']),
  });
  /** v2.0.0 library metadata: [level 1 beginner · 2 intermediate · 3 advanced, 'compound' | 'isolation', suggested rep range] */
  const META = {
    'barbell-bench-press': [2, 'c', '6-10'], 'incline-dumbbell-press': [1, 'c', '8-12'], 'dumbbell-fly': [1, 'i', '10-15'], 'cable-crossover': [1, 'i', '10-15'],
    'barbell-curl': [1, 'i', '8-12'], 'hammer-curl': [1, 'i', '10-12'], 'barbell-row': [2, 'c', '6-10'], 'lat-pulldown': [1, 'c', '8-12'],
    'seated-cable-row': [1, 'c', '8-12'], 'one-arm-dumbbell-row': [1, 'c', '8-12'], 'pull-up': [2, 'c', '5-10'], 'rope-pushdown': [1, 'i', '10-15'],
    'skullcrusher': [2, 'i', '8-12'], 'overhead-rope-extension': [1, 'i', '10-15'], 'close-grip-bench': [2, 'c', '6-10'], 'tricep-dip': [2, 'c', '6-12'],
    'tricep-kickback': [1, 'i', '12-15'], 'incline-dumbbell-curl': [1, 'i', '10-12'], 'concentration-curl': [1, 'i', '10-12'], 'preacher-curl': [1, 'i', '8-12'],
    'barbell-squat': [2, 'c', '5-8'], 'romanian-deadlift': [2, 'c', '8-10'], 'barbell-deadlift': [3, 'c', '3-6'], 'leg-press': [1, 'c', '8-12'],
    'lying-leg-curl': [1, 'i', '10-12'], 'leg-extension': [1, 'i', '12-15'], 'standing-calf-raise': [1, 'i', '10-15'], 'dumbbell-lunge': [1, 'c', '8-12'],
    'goblet-squat': [1, 'c', '8-12'], 'hip-thrust': [2, 'c', '8-12'], 'overhead-press': [2, 'c', '5-8'], 'dumbbell-shoulder-press': [1, 'c', '8-12'],
    'lateral-raise': [1, 'i', '12-15'], 'face-pull': [1, 'i', '12-15'], 'rear-delt-raise': [1, 'i', '12-15'], 'cable-crunch': [1, 'i', '10-15'],
    'hanging-leg-raise': [2, 'i', '8-15'], 'plank': [1, 'i', '30s'], 'russian-twist': [1, 'i', '12-20'], 'crunch': [1, 'i', '12-20'],
    'farmers-walk': [1, 'c', '30s'], 'push-up': [1, 'c', '8-15'], 'arm-circles': [1, 'i', '30s'], 'bodyweight-squat': [1, 'c', '12-20'],
    'cat-stretch': [1, 'i', '30s'], 'childs-pose': [1, 'i', '30s'], 'worlds-greatest-stretch': [1, 'c', '5'], 'hip-circles': [1, 'i', '30s'],
    'mountain-climbers': [1, 'c', '30s'], 'band-pull-apart': [1, 'i', '15-20'], 'scapular-pull-up': [1, 'i', '8-12'], 'back-extension': [1, 'c', '10-15'],
    'hip-flexor-stretch': [1, 'i', '30s'], 'single-leg-glute-bridge': [1, 'i', '10-15'], 'easy-cardio': [1, 'c', '5 min'],
    'dumbbell-bench-press': [1, 'c', '8-12'], 'incline-barbell-bench': [2, 'c', '6-10'], 'decline-bench-press': [2, 'c', '6-10'], 'machine-chest-press': [1, 'c', '8-12'],
    'pec-deck': [1, 'i', '10-15'], 'chest-dip': [2, 'c', '6-12'], 'incline-push-up': [1, 'c', '8-15'], 'dumbbell-floor-press': [1, 'c', '8-12'],
    'smith-machine-squat': [1, 'c', '8-12'], 'hack-squat': [1, 'c', '8-12'], 'seated-leg-curl': [1, 'i', '10-12'], 'front-squat': [3, 'c', '5-8'],
    'bulgarian-split-squat': [2, 'c', '8-12'], 'dumbbell-step-up': [1, 'c', '8-12'], 'walking-lunge': [1, 'c', '10-12'], 'seated-calf-raise': [1, 'i', '12-15'],
    'hip-abduction': [1, 'i', '12-15'], 'hip-adduction': [1, 'i', '12-15'], 'barbell-glute-bridge': [1, 'c', '8-12'], 'kettlebell-swing': [2, 'c', '12-20'],
    'stiff-leg-dumbbell-deadlift': [1, 'c', '8-12'], 'sumo-deadlift': [3, 'c', '3-6'], 'ez-bar-curl': [1, 'i', '8-12'], 'dumbbell-curl': [1, 'i', '8-12'],
    'cable-rope-hammer-curl': [1, 'i', '10-15'], 'overhead-dumbbell-extension': [1, 'i', '10-12'], 'machine-tricep-extension': [1, 'i', '10-15'],
    'arnold-press': [2, 'c', '8-12'], 'machine-shoulder-press': [1, 'c', '8-12'], 'cable-lateral-raise': [1, 'i', '12-15'], 'barbell-shrug': [1, 'i', '10-15'],
    'dumbbell-shrug': [1, 'i', '10-15'], 'chin-up': [2, 'c', '5-10'], 't-bar-row': [2, 'c', '6-10'], 'straight-arm-pulldown': [1, 'i', '10-15'],
    'inverted-row': [1, 'c', '8-12'], 'two-dumbbell-row': [1, 'c', '8-12'], 'machine-row': [1, 'c', '8-12'], 'wrist-curl': [1, 'i', '12-20'],
    'reverse-wrist-curl': [1, 'i', '12-20'], 'ab-wheel': [2, 'i', '6-12'], 'side-plank': [1, 'i', '30s'], 'lying-leg-raise': [1, 'i', '10-15'],
  };
  // v2.2.0 FEATURE 3: +272 exercises from free-exercise-db (exlib.js). Same shape as the rest; `ext` marks them (pictures in
  // images/exercises-x/, loaded on demand), `cat` = 'stretch' | 'plyo' | 'olympic' | ''. The hand-written ones above always win.
  const EXT_IDS = new Set();
  for (const r of ExLib || []) {
    const [id, name, muscle, equipment, muscles, image, cues, m, cat] = r;
    if (!id || EXERCISES[id]) continue;
    EXERCISES[id] = { id, name, muscle, muscles, equipment, image, cues, mistakes: [], videos: [], ext: true, cat: cat || '' };
    META[id] = m; EXT_IDS.add(id);
  }
  // v3.3.0: Posture & Stretch group (posture.js). 15 new exercises (own pictures, `own`) + condition tags on 10 existing ones.
  // `post` = in the group, `tags` = what people search for ("frozen shoulder", "tech neck"...), `timed` = logged as seconds held.
  const POST_IDS = [];
  for (const r of (Posture && Posture.NEW) || []) {
    if (EXERCISES[r.id]) continue;
    EXERCISES[r.id] = { id: r.id, name: r.name, muscle: r.muscle, muscles: r.muscles, equipment: r.equipment, image: r.id, cues: r.cues, mistakes: [], videos: [],
      own: true, post: true, cat: 'posture', timed: !!r.timed, tags: r.tags, safety: r.note || '' };
    META[r.id] = [1, 'i', r.reps]; POST_IDS.push(r.id);
  }
  for (const id of Object.keys((Posture && Posture.OVERLAY) || {})) {
    const e = EXERCISES[id], o = Posture.OVERLAY[id]; if (!e) continue;
    e.post = true; e.tags = o.tags; if (o.timed) { e.timed = true; META[id] = [(META[id] || [1])[0], 'i', '30s']; } POST_IDS.push(id);
  }
  const isTimed = id => !!(EXERCISES[id] && EXERCISES[id].timed);
  const postureIds = () => POST_IDS.slice();
  const POSTURE_SAFETY = (Posture && Posture.SAFETY) || 'Go gently and stop if you feel sharp pain. See a physio or doctor for injuries.';
  const POSTURE_HELP = (Posture && Posture.HELP) || [];
  const MOBILITY_ROUTINES = ((Posture && Posture.ROUTINES) || []).slice();
  const LEVELS = ['', 'Beginner', 'Intermediate', 'Advanced'];
  const EQUIP_LABEL = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Bodyweight', band: 'Band', 'ez-bar': 'EZ bar', kettlebell: 'Kettlebell', other: 'Other' };
  const WARMUP_ONLY = new Set(['arm-circles', 'cat-stretch', 'childs-pose', 'worlds-greatest-stretch', 'hip-circles', 'hip-flexor-stretch', 'easy-cardio', 'scapular-pull-up', 'mountain-climbers']);
  const isWarmOnly = id => WARMUP_ONLY.has(id) || !!(EXERCISES[id] && (EXERCISES[id].cat === 'stretch' || EXERCISES[id].cat === 'posture')); // v2.2.0: library stretches too
  /** { level: 1-3, levelName, type: 'compound' | 'isolation', reps, equipment, equipLabel, stretch } for a library id */
  function libMeta(id) {
    const e = EXERCISES[id]; if (!e) return null;
    const m = META[id] || [1, 'i', '8-12'];
    return { level: m[0], levelName: LEVELS[m[0]], type: m[1] === 'c' ? 'compound' : 'isolation', reps: m[2], equipment: e.equipment, equipLabel: EQUIP_LABEL[e.equipment] || e.equipment, stretch: isWarmOnly(id), ext: !!e.ext, cat: e.cat || '', post: !!e.post, timed: !!e.timed };
  }
  /** library filter: { q, muscle, equipment, type, level, ids (favourites) } */
  function filterLibrary(f) {
    f = f || {};
    let list = searchLibrary(f.q || '');
    if (f.muscle) list = list.filter(e => e.muscle === f.muscle || (f.muscle === 'back' && e.muscle === 'back'));
    if (f.equipment) list = list.filter(e => (f.equipment === 'home' ? HOME_EQUIP.has(e.equipment) : e.equipment === f.equipment));
    if (f.type === 'stretch') list = list.filter(e => isWarmOnly(e.id)); // v2.2.0 categories
    else if (f.type === 'posture') list = list.filter(e => e.post); // v3.3.0 Posture & Stretch
    else if (f.type === 'plyo' || f.type === 'olympic') list = list.filter(e => e.cat === f.type);
    else if (f.type) list = list.filter(e => libMeta(e.id).type === f.type);
    if (f.level) list = list.filter(e => libMeta(e.id).level <= +f.level);
    if (f.move) list = list.filter(e => movementOf(e.id) === f.move); // v3.1.0
    if (f.ids) { const s = new Set(f.ids); list = list.filter(e => s.has(e.id)); }
    return list;
  }
  const HOME_EQUIP = new Set(['bodyweight', 'dumbbell', 'band', 'kettlebell', 'other']);
  /**
   * Alternatives that train the same thing: same main muscle first, then shared muscles, same movement type, similar level.
   * opts.avoid: equipment to skip (e.g. the busy machine's type) · opts.equipment: allowed set. Never returns the exercise itself.
   */
  function alternativesFor(id, n = 6, opts = {}) {
    const a = EXERCISES[id]; if (!a) return [];
    const ma = libMeta(id), musA = (a.muscles || []).map(m => m.toLowerCase());
    const allow = opts.equipment ? new Set(opts.equipment) : null;
    const scored = libraryList().filter(e => e.id !== id && !isWarmOnly(e.id) && e.muscle !== 'cardio' && (!allow || allow.has(e.equipment)) && (!opts.avoid || e.equipment !== opts.avoid)).map(e => {
      const m = libMeta(e.id), mus = (e.muscles || []).map(x => x.toLowerCase());
      let s = 0;
      if (e.muscle === a.muscle) s += 10;
      if (mus[0] && musA[0] && muscleGroupOf(mus[0]) === muscleGroupOf(musA[0])) s += 6;
      s += Math.min(4, mus.filter(x => musA.includes(x)).length * 2);
      if (a.equipment !== 'bodyweight' && e.equipment === 'bodyweight') s -= 3; // a loaded lift → prefer loaded swaps
      if (m.type === ma.type) s += 3;
      s -= Math.abs(m.level - ma.level);
      if (e.equipment !== a.equipment) s += 0.5; // a different tool is the usual reason to swap
      if (e.ext && !a.ext) s -= 2; // v2.2.0: the hand-picked library comes first; the big library fills in after
      return { e, s };
    }).filter(x => x.s >= 8).sort((x, y) => y.s - x.s || x.e.name.localeCompare(y.e.name));
    return scored.slice(0, n).map(x => x.e);
  }

  // ---- ready programs (adjustable once added) + a small local generator. No cloud, no AI service. ----
  const D = (title, list) => ({ title, exercises: list.map(([id, sets, reps]) => ({ id, sets, reps })) });
  const PROGRAMS = [
    { key: 'fb3', name: 'Full Body · 3 days', blurb: 'Three full-body days. Great first program or for busy weeks.', days: 3, level: 1, equip: 'gym', goal: 'general',
      list: [D('Full Body A', [['barbell-squat', 3, '6-8'], ['barbell-bench-press', 3, '6-10'], ['barbell-row', 3, '8-10'], ['lateral-raise', 2, '12-15'], ['plank', 2, '30s']]),
        D('Full Body B', [['romanian-deadlift', 3, '8-10'], ['overhead-press', 3, '6-10'], ['lat-pulldown', 3, '8-12'], ['dumbbell-lunge', 2, '10-12'], ['hammer-curl', 2, '10-12']]),
        D('Full Body C', [['leg-press', 3, '10-12'], ['incline-dumbbell-press', 3, '8-12'], ['seated-cable-row', 3, '10-12'], ['face-pull', 2, '12-15'], ['rope-pushdown', 2, '10-12']])] },
    { key: 'ul4', name: 'Upper / Lower · 4 days', blurb: 'Upper and lower body twice a week. Strength and size.', days: 4, level: 2, equip: 'gym', goal: 'muscle',
      list: [D('Upper A', [['barbell-bench-press', 4, '6-8'], ['barbell-row', 4, '6-8'], ['overhead-press', 3, '8-10'], ['lat-pulldown', 3, '8-12'], ['barbell-curl', 2, '10-12'], ['rope-pushdown', 2, '10-12']]),
        D('Lower A', [['barbell-squat', 4, '5-8'], ['romanian-deadlift', 3, '8-10'], ['leg-extension', 3, '12-15'], ['lying-leg-curl', 3, '10-12'], ['standing-calf-raise', 3, '12-15']]),
        D('Upper B', [['incline-dumbbell-press', 4, '8-10'], ['seated-cable-row', 4, '8-12'], ['dumbbell-shoulder-press', 3, '8-12'], ['pull-up', 3, '6-10'], ['hammer-curl', 2, '10-12'], ['overhead-rope-extension', 2, '10-12']]),
        D('Lower B', [['leg-press', 4, '8-12'], ['hip-thrust', 3, '8-12'], ['bulgarian-split-squat', 3, '8-10'], ['seated-leg-curl', 3, '10-12'], ['hanging-leg-raise', 3, '10-15']])] },
    { key: 'ppl', name: 'Push / Pull / Legs', blurb: 'The classic split. Run it 3 days, or twice through for 6.', days: 3, level: 2, equip: 'gym', goal: 'muscle',
      list: [D('Push', [['barbell-bench-press', 4, '6-10'], ['overhead-press', 3, '6-10'], ['incline-dumbbell-press', 3, '8-12'], ['lateral-raise', 3, '12-15'], ['rope-pushdown', 3, '10-12'], ['overhead-rope-extension', 2, '10-12']]),
        D('Pull', [['barbell-row', 4, '6-10'], ['lat-pulldown', 3, '8-12'], ['seated-cable-row', 3, '10-12'], ['face-pull', 3, '12-15'], ['barbell-curl', 3, '8-12'], ['hammer-curl', 2, '10-12']]),
        D('Legs', [['barbell-squat', 4, '5-8'], ['romanian-deadlift', 3, '8-10'], ['leg-press', 3, '10-12'], ['lying-leg-curl', 3, '10-12'], ['standing-calf-raise', 4, '12-15']])] },
    { key: 'bb5', name: '5-day Bodybuilding Split', blurb: 'One main area a day, lots of volume. For experienced lifters.', days: 5, level: 3, equip: 'gym', goal: 'muscle',
      list: [D('Chest', [['barbell-bench-press', 4, '6-10'], ['incline-dumbbell-press', 3, '8-12'], ['machine-chest-press', 3, '10-12'], ['pec-deck', 3, '12-15'], ['chest-dip', 2, '8-12']]),
        D('Back', [['barbell-row', 4, '6-10'], ['pull-up', 3, '6-10'], ['lat-pulldown', 3, '8-12'], ['seated-cable-row', 3, '10-12'], ['straight-arm-pulldown', 2, '12-15']]),
        D('Legs', [['barbell-squat', 4, '5-8'], ['leg-press', 3, '10-12'], ['romanian-deadlift', 3, '8-10'], ['leg-extension', 3, '12-15'], ['seated-leg-curl', 3, '10-12'], ['standing-calf-raise', 4, '12-15']]),
        D('Shoulders', [['overhead-press', 4, '6-10'], ['arnold-press', 3, '8-12'], ['lateral-raise', 4, '12-15'], ['face-pull', 3, '12-15'], ['barbell-shrug', 3, '10-15']]),
        D('Arms', [['close-grip-bench', 3, '6-10'], ['barbell-curl', 3, '8-12'], ['skullcrusher', 3, '8-12'], ['incline-dumbbell-curl', 3, '10-12'], ['rope-pushdown', 3, '12-15'], ['hammer-curl', 3, '10-12']])] },
    { key: 'beg', name: 'Beginner · 3 days', blurb: 'Simple machine and dumbbell moves to learn the basics safely.', days: 3, level: 1, equip: 'gym', goal: 'general',
      list: [D('Beginner A', [['leg-press', 3, '10-12'], ['machine-chest-press', 3, '10-12'], ['lat-pulldown', 3, '10-12'], ['dumbbell-shoulder-press', 2, '10-12'], ['plank', 2, '30s']]),
        D('Beginner B', [['goblet-squat', 3, '10-12'], ['dumbbell-bench-press', 3, '10-12'], ['seated-cable-row', 3, '10-12'], ['seated-leg-curl', 2, '10-12'], ['dumbbell-curl', 2, '10-12']]),
        D('Beginner C', [['smith-machine-squat', 3, '10-12'], ['incline-dumbbell-press', 3, '10-12'], ['machine-row', 3, '10-12'], ['lateral-raise', 2, '12-15'], ['rope-pushdown', 2, '12-15']])] },
    { key: 'home', name: 'Home · Dumbbells + Body Weight', blurb: 'No machines needed: a pair of dumbbells and the floor.', days: 3, level: 1, equip: 'home', goal: 'general',
      list: [D('Home A', [['goblet-squat', 3, '10-15'], ['push-up', 3, '8-15'], ['two-dumbbell-row', 3, '10-12'], ['dumbbell-shoulder-press', 3, '10-12'], ['plank', 3, '30s']]),
        D('Home B', [['stiff-leg-dumbbell-deadlift', 3, '10-12'], ['dumbbell-floor-press', 3, '10-12'], ['one-arm-dumbbell-row', 3, '10-12'], ['bulgarian-split-squat', 3, '8-12'], ['dumbbell-curl', 2, '10-12']]),
        D('Home C', [['dumbbell-lunge', 3, '10-12'], ['incline-push-up', 3, '10-15'], ['inverted-row', 3, '8-12'], ['lateral-raise', 3, '12-15'], ['lying-leg-raise', 3, '10-15']])] },
    // ---- v2.2.0: 8 more programs (14 in all), beginner → advanced, gym / home / no equipment. `block` = the training block that suits it.
    { key: 'str5', name: 'Beginner Strength 5×5', blurb: 'Three big barbell lifts a day, A/B/A. Add a little weight every session.', days: 3, level: 1, equip: 'gym', goal: 'strength', block: 'linear',
      list: [D('Strength A', [['barbell-squat', 5, '5'], ['barbell-bench-press', 5, '5'], ['barbell-row', 5, '5'], ['plank', 2, '30s']]),
        D('Strength B', [['barbell-squat', 5, '5'], ['overhead-press', 5, '5'], ['barbell-deadlift', 1, '5'], ['chin-up', 2, '5-8']]),
        D('Strength A2', [['barbell-squat', 5, '5'], ['barbell-bench-press', 5, '5'], ['barbell-row', 5, '5'], ['hanging-leg-raise', 2, '8-12']])] },
    { key: 'fb2', name: 'Full Body · 2 days', blurb: 'Only two days free? Hit everything twice a week in about an hour.', days: 2, level: 1, equip: 'gym', goal: 'general',
      list: [D('Full Body 1', [['barbell-squat', 3, '6-8'], ['barbell-bench-press', 3, '6-10'], ['lat-pulldown', 3, '8-12'], ['romanian-deadlift', 2, '8-10'], ['lateral-raise', 2, '12-15'], ['dumbbell-curl', 2, '10-12']]),
        D('Full Body 2', [['leg-press', 3, '10-12'], ['overhead-press', 3, '6-10'], ['seated-cable-row', 3, '10-12'], ['hip-thrust', 2, '8-12'], ['incline-dumbbell-press', 2, '8-12'], ['rope-pushdown', 2, '10-12']])] },
    { key: 'db4', name: 'Dumbbells Only · Upper / Lower', blurb: 'Four days with just dumbbells and a bench. Real progress at home.', days: 4, level: 2, equip: 'home', goal: 'muscle', block: 'hyper',
      list: [D('DB Upper A', [['dumbbell-bench-press', 4, '8-10'], ['one-arm-dumbbell-row', 4, '8-12'], ['dumbbell-shoulder-press', 3, '8-12'], ['lateral-raise', 3, '12-15'], ['dumbbell-curl', 2, '10-12'], ['overhead-dumbbell-extension', 2, '10-12']]),
        D('DB Lower A', [['goblet-squat', 4, '8-12'], ['stiff-leg-dumbbell-deadlift', 3, '8-12'], ['bulgarian-split-squat', 3, '8-10'], ['standing-dumbbell-calf-raise', 3, '12-15'], ['plank', 3, '30-45s']]),
        D('DB Upper B', [['incline-dumbbell-press', 4, '8-12'], ['two-dumbbell-row', 4, '8-12'], ['arnold-press', 3, '8-12'], ['reverse-dumbbell-fly', 3, '12-15'], ['hammer-curl', 2, '10-12'], ['tricep-kickback', 2, '12-15']]),
        D('DB Lower B', [['dumbbell-rear-lunge', 3, '8-12'], ['dumbbell-step-up', 3, '8-10'], ['single-leg-glute-bridge', 3, '10-12'], ['dumbbell-squat', 3, '10-12'], ['lying-leg-raise', 3, '10-15']])] },
    { key: 'bw3', name: 'No Equipment · Body Weight', blurb: 'Floor, a wall and a sturdy table. Make moves harder as you get stronger.', days: 3, level: 1, equip: 'bodyweight', goal: 'general',
      list: [D('Body Weight A', [['bodyweight-squat', 3, '12-20'], ['push-up', 3, '6-15'], ['inverted-row', 3, '6-12'], ['glute-bridge', 3, '12-15'], ['plank', 3, '30s']]),
        D('Body Weight B', [['walking-lunge', 3, '10-12'], ['incline-push-up', 3, '10-15'], ['single-leg-glute-bridge', 3, '10-12'], ['bench-dips', 3, '8-12'], ['dead-bug', 3, '8-10']]),
        D('Body Weight C', [['step-up-with-knee-raise', 3, '10-12'], ['close-grip-push-up', 3, '6-12'], ['inverted-row', 3, '6-12'], ['nordic-curl-natural-glute-ham-raise', 2, '3-6'], ['side-plank', 2, '20-30s']])] },
    { key: 'glute4', name: 'Glutes & Legs Focus · 4 days', blurb: 'Two lower days built around hip thrusts and squats, two lighter upper days.', days: 4, level: 2, equip: 'gym', goal: 'muscle',
      list: [D('Glutes + Hamstrings', [['hip-thrust', 4, '8-12'], ['romanian-deadlift', 3, '8-10'], ['bulgarian-split-squat', 3, '8-10'], ['seated-leg-curl', 3, '10-12'], ['hip-abduction', 3, '15-20']]),
        D('Upper A', [['incline-dumbbell-press', 3, '8-12'], ['lat-pulldown', 3, '8-12'], ['seated-cable-row', 3, '10-12'], ['lateral-raise', 3, '12-15'], ['face-pull', 2, '12-15']]),
        D('Quads + Glutes', [['barbell-squat', 4, '6-10'], ['leg-press', 3, '10-12'], ['walking-lunge', 3, '10-12'], ['leg-extension', 3, '12-15'], ['barbell-glute-bridge', 3, '10-12']]),
        D('Upper B', [['dumbbell-shoulder-press', 3, '8-12'], ['one-arm-dumbbell-row', 3, '8-12'], ['push-up', 3, '8-15'], ['dumbbell-curl', 2, '10-12'], ['rope-pushdown', 2, '10-12']])] },
    { key: 'phul4', name: 'Power + Size · Upper / Lower', blurb: 'Two heavy days for strength, two volume days for size.', days: 4, level: 3, equip: 'gym', goal: 'strength', block: 'strength',
      list: [D('Upper Power', [['barbell-bench-press', 4, '3-5'], ['barbell-row', 4, '3-5'], ['overhead-press', 3, '5-8'], ['pull-up', 3, '6-10'], ['barbell-curl', 2, '6-10'], ['skullcrusher', 2, '6-10']]),
        D('Lower Power', [['barbell-squat', 4, '3-5'], ['barbell-deadlift', 3, '3-5'], ['leg-press', 3, '10-15'], ['lying-leg-curl', 3, '6-10'], ['standing-calf-raise', 4, '6-10']]),
        D('Upper Size', [['incline-barbell-bench', 4, '8-12'], ['seated-cable-row', 4, '8-12'], ['dumbbell-fly', 3, '10-12'], ['lateral-raise', 3, '12-15'], ['incline-dumbbell-curl', 3, '10-12'], ['rope-pushdown', 3, '10-12']]),
        D('Lower Size', [['front-squat', 4, '8-12'], ['romanian-deadlift', 3, '8-12'], ['bulgarian-split-squat', 3, '10-12'], ['leg-extension', 3, '12-15'], ['seated-leg-curl', 3, '12-15'], ['seated-calf-raise', 4, '12-15']])] },
    { key: 'w531s', name: '5/3/1-style Strength · 4 days', blurb: 'One main lift a day on percentages of your max, then assistance work. Run it with a 5/3/1 block.', days: 4, level: 3, equip: 'gym', goal: 'strength', block: 'w531',
      list: [D('Press Day', [['overhead-press', 3, '5/3/1'], ['chin-up', 5, '5-10'], ['dumbbell-bench-press', 5, '10'], ['face-pull', 3, '15']]),
        D('Deadlift Day', [['barbell-deadlift', 3, '5/3/1'], ['bulgarian-split-squat', 4, '8-10'], ['hanging-leg-raise', 4, '10-15'], ['back-extension', 3, '12']]),
        D('Bench Day', [['barbell-bench-press', 3, '5/3/1'], ['barbell-row', 5, '8-10'], ['chest-dip', 3, '8-12'], ['hammer-curl', 3, '10-12']]),
        D('Squat Day', [['barbell-squat', 3, '5/3/1'], ['romanian-deadlift', 4, '8-10'], ['leg-press', 3, '12'], ['ab-wheel', 3, '8-12']])] },
    { key: 'ppl6', name: 'Push / Pull / Legs · 6 days', blurb: 'Each muscle twice a week with a heavy and a volume day. High work load.', days: 6, level: 3, equip: 'gym', goal: 'muscle', block: 'hyper',
      list: [D('Push (heavy)', [['barbell-bench-press', 4, '5-8'], ['overhead-press', 3, '6-8'], ['incline-dumbbell-press', 3, '8-10'], ['lateral-raise', 4, '12-15'], ['skullcrusher', 3, '8-10']]),
        D('Pull (heavy)', [['barbell-deadlift', 3, '3-5'], ['pull-up', 4, '6-8'], ['barbell-row', 3, '6-8'], ['face-pull', 3, '12-15'], ['barbell-curl', 3, '8-10']]),
        D('Legs (heavy)', [['barbell-squat', 4, '5-8'], ['romanian-deadlift', 3, '8-10'], ['leg-press', 3, '10-12'], ['lying-leg-curl', 3, '10-12'], ['standing-calf-raise', 4, '10-12']]),
        D('Push (volume)', [['incline-barbell-bench', 4, '8-12'], ['dumbbell-shoulder-press', 3, '10-12'], ['cable-crossover', 3, '12-15'], ['cable-lateral-raise', 4, '15-20'], ['rope-pushdown', 3, '12-15']]),
        D('Pull (volume)', [['lat-pulldown', 4, '10-12'], ['seated-cable-row', 4, '10-12'], ['straight-arm-pulldown', 3, '12-15'], ['rear-delt-raise', 3, '15-20'], ['incline-dumbbell-curl', 3, '10-12']]),
        D('Legs (volume)', [['hack-squat', 4, '10-12'], ['bulgarian-split-squat', 3, '10-12'], ['leg-extension', 3, '15'], ['seated-leg-curl', 3, '12-15'], ['seated-calf-raise', 4, '15-20']])] },
  ];
  /**
   * Local program generator (simple rules, no AI service): goal 'strength' | 'muscle' | 'general', level 1-3, days 2-6,
   * minutes 30-90, equipment 'gym' | 'dumbbells' | 'bodyweight', focus: muscle id or ''. Returns { name, blurb, list: [{ title, exercises }] }.
   */
  // ---------------- v2.1.0: movement patterns + Smart Swap ----------------
  // Every library exercise gets one movement pattern. A smart swap keeps the pattern (how the joint moves) and,
  // first of all, the primary muscle, so a swap trains the same thing in the same way.
  const PATTERN = {
    'h-push': ['barbell-bench-press', 'incline-dumbbell-press', 'close-grip-bench', 'push-up', 'dumbbell-bench-press', 'incline-barbell-bench', 'decline-bench-press', 'machine-chest-press', 'chest-dip', 'incline-push-up', 'dumbbell-floor-press', 'tricep-dip'],
    'v-push': ['overhead-press', 'dumbbell-shoulder-press', 'arnold-press', 'machine-shoulder-press'],
    'fly': ['dumbbell-fly', 'cable-crossover', 'pec-deck'],
    'h-pull': ['barbell-row', 'seated-cable-row', 'one-arm-dumbbell-row', 't-bar-row', 'inverted-row', 'two-dumbbell-row', 'machine-row'],
    'v-pull': ['lat-pulldown', 'pull-up', 'chin-up', 'straight-arm-pulldown', 'scapular-pull-up'],
    'squat': ['barbell-squat', 'leg-press', 'goblet-squat', 'bodyweight-squat', 'smith-machine-squat', 'hack-squat', 'front-squat'],
    'lunge': ['dumbbell-lunge', 'bulgarian-split-squat', 'dumbbell-step-up', 'walking-lunge'],
    'hinge': ['romanian-deadlift', 'barbell-deadlift', 'hip-thrust', 'back-extension', 'single-leg-glute-bridge', 'barbell-glute-bridge', 'kettlebell-swing', 'stiff-leg-dumbbell-deadlift', 'sumo-deadlift'],
    'leg-curl': ['lying-leg-curl', 'seated-leg-curl'],
    'leg-ext': ['leg-extension'],
    'calf': ['standing-calf-raise', 'seated-calf-raise'],
    'curl': ['barbell-curl', 'hammer-curl', 'incline-dumbbell-curl', 'concentration-curl', 'preacher-curl', 'ez-bar-curl', 'dumbbell-curl', 'cable-rope-hammer-curl'],
    'tri-ext': ['rope-pushdown', 'skullcrusher', 'overhead-rope-extension', 'tricep-kickback', 'overhead-dumbbell-extension', 'machine-tricep-extension'],
    'raise': ['lateral-raise', 'face-pull', 'rear-delt-raise', 'cable-lateral-raise', 'band-pull-apart'],
    'shrug': ['barbell-shrug', 'dumbbell-shrug'],
    'hip': ['hip-abduction', 'hip-adduction'],
    'core': ['cable-crunch', 'hanging-leg-raise', 'plank', 'russian-twist', 'crunch', 'ab-wheel', 'side-plank', 'lying-leg-raise', 'mountain-climbers'],
    'carry': ['farmers-walk'],
    'wrist': ['wrist-curl', 'reverse-wrist-curl'],
  };
  const PATTERN_LABEL = { 'h-push': 'Horizontal press', 'v-push': 'Overhead press', fly: 'Chest fly', 'h-pull': 'Row', 'v-pull': 'Vertical pull', squat: 'Squat', lunge: 'Lunge / single leg', hinge: 'Hip hinge', 'leg-curl': 'Leg curl', 'leg-ext': 'Leg extension', calf: 'Calf raise', curl: 'Curl', 'tri-ext': 'Triceps extension', raise: 'Raise', shrug: 'Shrug', hip: 'Hip machine', core: 'Core', carry: 'Carry', wrist: 'Wrist' };
  const PATTERN_OF = {};
  for (const [p, ids] of Object.entries(PATTERN)) for (const id of ids) PATTERN_OF[id] = p;
  const patternOf = id => PATTERN_OF[id] || null;
  // v3.1.0: broad movement category for every library exercise (library filter). Uses the movement pattern when known,
  // otherwise the name, category and main muscle. Read-only: nothing is stored.
  const MOVE_LABEL = { push: 'Push: press, fly, dip', pull: 'Pull: row, pulldown, shrug', squat: 'Squat & leg press', hinge: 'Hinge: deadlift, bridge, leg curl',
    lunge: 'Lunge & single leg', arms: 'Arms: curls & extensions', raise: 'Shoulder raises', calf: 'Calves', core: 'Core', carry: 'Carry & full body',
    stretch: 'Stretch & mobility', cardio: 'Cardio & jumps', olympic: 'Olympic lifts' };
  const PAT_MOVE = { 'h-push': 'push', 'v-push': 'push', fly: 'push', 'h-pull': 'pull', 'v-pull': 'pull', shrug: 'pull', squat: 'squat', 'leg-ext': 'squat',
    hinge: 'hinge', 'leg-curl': 'hinge', hip: 'hinge', lunge: 'lunge', curl: 'arms', 'tri-ext': 'arms', wrist: 'arms', raise: 'raise', calf: 'calf', core: 'core', carry: 'carry' };
  const MOVE_CACHE = {};
  function movementOf(id) {
    if (MOVE_CACHE[id]) return MOVE_CACHE[id];
    const e = EXERCISES[id]; if (!e) return null;
    const n = (e.name || '').toLowerCase(), m = e.muscle || '';
    const r = (() => {
      if (isWarmOnly(id) || e.cat === 'stretch' || /stretch|mobility|circles|child.s pose|cat stretch/.test(n)) return 'stretch';
      if (e.cat === 'olympic' || /\bclean\b|snatch|jerk/.test(n)) return 'olympic';
      if (e.cat === 'plyo' || m === 'cardio' || /jump|burpee|jack|sprint|cardio|bike|rope skip|skipping|high knees|battle rope/.test(n)) return 'cardio';
      if (PAT_MOVE[patternOf(id)]) return PAT_MOVE[patternOf(id)];
      if (/carry|farmer|suitcase|get.up|walk(?!ing lunge)/.test(n)) return 'carry';
      if (/calf/.test(n) || m === 'calves') return 'calf';
      if (/curl/.test(n)) return m === 'hamstrings' ? 'hinge' : 'arms';
      if (m === 'triceps' && /extension|kickback|pushdown|push.down|skull|crusher/.test(n)) return 'arms';
      if (/lunge|split squat|step.?up|pistol|single.leg squat|skater/.test(n)) return 'lunge';
      if (/squat|leg press|hack/.test(n)) return 'squat';
      if (/deadlift|\brdl\b|good morning|thrust|bridge|swing|hyperextension|back extension|pull.through|kickback|abduct|adduct/.test(n)) return 'hinge';
      if (/crunch|plank|sit.?up|twist|leg raise|knee raise|rollout|roll.out|dead bug|chop|windmill|flutter|v.up|toe touch|heel touch|pallof|side bend|hollow|jackknife|pike|elbow to knee|tuck/.test(n) || m === 'abs') return 'core';
      if (/rear delt|reverse (dumbbell |machine |cable )?fly|face pull|external rotation/.test(n) || (/raise|lateral/.test(n) && m === 'shoulders')) return 'raise';
      if (/fly|flye|crossover|press|push.?up|dip|bench/.test(n)) return 'push';
      if (/row|pull.?up|chin|pulldown|pull.down|shrug|pullover|face pull|pull.apart/.test(n)) return 'pull';
      return { chest: 'push', shoulders: 'raise', back: 'pull', biceps: 'arms', triceps: 'arms', forearms: 'arms', quads: 'squat', hamstrings: 'hinge', glutes: 'hinge' }[m] || 'carry';
    })();
    return (MOVE_CACHE[id] = r);
  }
  /** Smart Swap: [{ id, name, why: 'best' | 'pattern' | 'similar' }] — same primary muscle + same movement first,
   *  then the same movement for a neighbouring muscle, then the general "trains the same muscles" list. */
  function smartSwaps(id, n = 8, opts = {}) {
    const a = EXERCISES[id]; if (!a) return [];
    const pat = patternOf(id), avoid = new Set([id].concat(opts.avoid || []));
    const usable = e => e && !avoid.has(e.id) && !isWarmOnly(e.id) && e.muscle !== 'cardio';
    const musA = (a.muscles || []).map(m => m.toLowerCase()), loaded = a.equipment !== 'bodyweight';
    const score = e => { const mus = (e.muscles || []).map(m => m.toLowerCase()), shared = mus.filter(m => musA.includes(m)).length;
      return (e.muscle === a.muscle ? 4 : 0) + Math.min(6, shared * 2) - 2 * Math.abs((libMeta(e.id).level || 1) - (libMeta(id).level || 1)) - (loaded && e.equipment === 'bodyweight' ? 5 : 0) - (libMeta(e.id).type !== libMeta(id).type ? 3 : 0) + (e.equipment !== a.equipment ? 0.5 : 0); };
    const cands = pat ? Object.values(EXERCISES).filter(e => usable(e) && patternOf(e.id) === pat).map(e => ({ e, s: score(e) })).sort((x, y) => y.s - x.s) : [];
    const out = [], seen = new Set();
    const push = (e, why) => { if (out.length < n && !seen.has(e.id)) { seen.add(e.id); out.push({ id: e.id, name: e.name, muscle: e.muscle, equipment: e.equipment, why }); } };
    cands.forEach(c => push(c.e, c.e.muscle === a.muscle ? 'best' : 'pattern'));
    alternativesFor(id, n, { avoid: [...avoid] }).forEach(e => push(EXERCISES[e.id], 'similar'));
    return out;
  }

  function generateProgram(o) {
    o = o || {};
    const days = Math.max(2, Math.min(6, Math.round(+o.days) || 3)), level = Math.max(1, Math.min(3, Math.round(+o.level) || 1));
    const mins = Math.max(20, Math.min(120, +o.minutes || 60)), goal = ['strength', 'muscle', 'general'].includes(o.goal) ? o.goal : 'general';
    const equip = ['gym', 'dumbbells', 'bodyweight'].includes(o.equipment) ? o.equipment : 'gym';
    const ok = { gym: null, dumbbells: new Set(['dumbbell', 'bodyweight', 'band', 'kettlebell', 'other']), bodyweight: new Set(['bodyweight', 'band', 'other']) }[equip];
    const nEx = Math.max(3, Math.min(8, Math.round((mins - 5) / 9)));
    const split = days <= 3 ? Array.from({ length: days }, (_, i) => 'Full Body ' + 'ABC'[i % 3])
      : days === 4 ? ['Upper A', 'Lower A', 'Upper B', 'Lower B']
      : days === 5 ? ['Push', 'Pull', 'Legs', 'Upper', 'Lower'] : ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B'];
    const slotsFor = t => {
      const k = t.replace(/ [ABC]$/, '');
      if (k === 'Full Body') return ['quads', 'chest', 'back', 'hamstrings', 'shoulders', 'back', 'biceps', 'triceps', 'abs'];
      if (k === 'Upper') return ['chest', 'back', 'shoulders', 'back', 'chest', 'biceps', 'triceps', 'reardelt'];
      if (k === 'Lower') return ['quads', 'hamstrings', 'glutes', 'quads', 'calves', 'abs', 'hamstrings'];
      if (k === 'Push') return ['chest', 'shoulders', 'chest', 'triceps', 'shoulders', 'triceps', 'chest'];
      if (k === 'Pull') return ['back', 'back', 'biceps', 'reardelt', 'back', 'biceps', 'forearms'];
      return ['quads', 'hamstrings', 'quads', 'glutes', 'calves', 'abs', 'hamstrings'];
    };
    const usableAll = libraryList().filter(e => !isWarmOnly(e.id) && e.muscle !== 'cardio' && e.cat !== 'olympic' && e.cat !== 'plyo' && (!ok || ok.has(e.equipment)) && libMeta(e.id).level <= level);
    const usable = usableAll.filter(e => !e.ext), usableExt = usableAll.filter(e => e.ext); // v2.2.0: well-known lifts first; the big library only fills gaps
    const rx = (m, first) => goal === 'strength' ? (m.type === 'compound' && first ? [4, '4-6'] : m.type === 'compound' ? [3, '6-8'] : [3, m.reps])
      : goal === 'muscle' ? (m.type === 'compound' && first ? [4, '6-10'] : [3, m.reps]) : [3, m.reps];
    const REAR = ['face-pull', 'rear-delt-raise', 'band-pull-apart'], FALLBACK = { hamstrings: ['glutes'], glutes: ['hamstrings'], reardelt: ['shoulders'], forearms: ['biceps'], calves: [] };
    const poolIn = (list, m, picked) => list.filter(e => (m === 'reardelt' ? REAR.includes(e.id) : e.muscle === m && !(m === 'shoulders' && REAR.includes(e.id))) && !picked.some(p => p.id === e.id));
    const poolFor = (m, picked) => { const p = poolIn(usable, m, picked); return p.length ? p : poolIn(usableExt, m, picked); };
    const used = new Map();
    const list = split.map((title, di) => {
      let slots = slotsFor(title).slice();
      if (o.focus && slots.includes(o.focus)) slots.splice(2, 0, o.focus);
      const picked = [];
      slots.forEach((m, si) => {
        if (picked.length >= nEx) return;
        let pool = poolFor(m, picked);
        for (const f of FALLBACK[m] || []) if (!pool.length) pool = poolFor(f, picked);
        if (!pool.length) return;
        // compounds first in the day, then rotate through options so A/B days differ
        pool.sort((a, b) => (libMeta(b.id).type === 'compound') - (libMeta(a.id).type === 'compound') || (used.get(a.id) || 0) - (used.get(b.id) || 0) || (si < 2 ? libMeta(b.id).level - libMeta(a.id).level : 0));
        const e = pool[(di + si) % Math.min(pool.length, si < 2 ? 2 : 3)] || pool[0];
        used.set(e.id, (used.get(e.id) || 0) + 1);
        const m2 = libMeta(e.id), r = /s$|min/.test(m2.reps) ? [3, m2.reps] : rx(m2, picked.length < 2);
        picked.push({ id: e.id, sets: r[0], reps: r[1] });
      });
      return { title, exercises: picked };
    }).filter(d => d.exercises.length);
    const gName = { strength: 'Strength', muscle: 'Muscle', general: 'Fitness' }[goal], eName = { gym: 'Gym', dumbbells: 'Dumbbells', bodyweight: 'Body weight' }[equip];
    return { key: 'gen', name: `${gName} · ${days} days · ${eName}`, blurb: `${days} days a week, about ${mins} minutes, ${LEVELS[level].toLowerCase()} level${o.focus ? `, extra ${o.focus}` : ''}.`, days, list };
  }
  /** which weekdays (0=Sun) a program with n training days uses: matches the built-in N-day plans */
  function programWeekdays(n) {
    return ({ 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] })[Math.max(2, Math.min(6, n))];
  }

  // helpers to write day templates compactly
  const ex = (id, sets, reps, extra) => Object.assign({ id, sets, reps }, extra || {});
  const wu = (id, sets, reps, detail) => ({ id, sets, reps, detail: detail || '' });

  const CARDIO = [wu('easy-cardio', 1, '5 min', 'Bike, rower, or brisk walk.')];

  const DAYS_5 = {
    1: { title: 'Chest + Biceps', focus: ['chest', 'biceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '15'), wu('push-up', 2, '8')]),
         exercises: [ex('barbell-bench-press', 3, '8-10'), ex('incline-dumbbell-press', 3, '8-10'), ex('dumbbell-fly', 3, '10-12'), ex('barbell-curl', 3, '8-10'), ex('hammer-curl', 3, '10-12')] },
    2: { title: 'Back + Triceps', focus: ['back', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('band-pull-apart', 2, '15'), wu('scapular-pull-up', 2, '8')]),
         exercises: [ex('barbell-row', 3, '8-10'), ex('lat-pulldown', 3, '8-10'), ex('seated-cable-row', 3, '10-12'), ex('rope-pushdown', 3, '10-12'), ex('skullcrusher', 3, '8-10')] },
    3: { title: 'Legs', focus: ['quads', 'hamstrings', 'glutes', 'calves'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '10'), wu('worlds-greatest-stretch', 2, '6')]),
         exercises: [ex('barbell-squat', 3, '6-8'), ex('romanian-deadlift', 3, '8-10'), ex('leg-press', 3, '10-12'), ex('lying-leg-curl', 3, '10-12'), ex('standing-calf-raise', 3, '12-15')] },
    4: { title: 'Shoulders + Abs', focus: ['shoulders', 'abs'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '15'), wu('band-pull-apart', 2, '15')]),
         exercises: [ex('overhead-press', 3, '6-8'), ex('lateral-raise', 3, '12-15'), ex('face-pull', 3, '12-15'), ex('cable-crunch', 3, '12-15'), ex('hanging-leg-raise', 3, '8-12')] },
    5: { title: 'Arms', focus: ['biceps', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '12')]),
         exercises: [ex('close-grip-bench', 3, '8-10'), ex('incline-dumbbell-curl', 3, '8-10', { superset: 'a' }), ex('skullcrusher', 3, '8-10', { superset: 'a' }), ex('concentration-curl', 3, '10-12', { superset: 'b' }), ex('tricep-kickback', 3, '10-12', { superset: 'b' })] },
    6: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch. Recover for Monday.' },
    0: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch. Recover for Monday.' },
  };

  const DAYS_7 = Object.assign({}, DAYS_5, {
    6: { title: 'Full Body', focus: ['back', 'quads', 'shoulders', 'abs'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '8'), wu('band-pull-apart', 2, '12')]),
         exercises: [ex('barbell-deadlift', 3, '5'), ex('dumbbell-lunge', 3, '8-10'), ex('pull-up', 3, '6-10'), ex('dumbbell-shoulder-press', 3, '8-10'), ex('plank', 3, '30s')] },
    0: { title: 'Active Recovery', focus: ['mobility'], rest: false, recovery: true,
         warmup: [wu('easy-cardio', 1, '8-10 min', 'Easy walk, bike, or rower.')],
         exercises: [ex('cat-stretch', 2, '8'), ex('worlds-greatest-stretch', 2, '6'), ex('hip-circles', 2, '8'), ex('childs-pose', 2, '30s'), ex('hip-flexor-stretch', 2, '30s')],
         note: 'Keep it easy. Mobility, light cardio, and stretch — no hard sets today.' },
  });

  const DAYS_3 = {
    1: { title: 'Push', focus: ['chest', 'shoulders', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '15'), wu('push-up', 2, '8')]),
         exercises: [ex('barbell-bench-press', 3, '8-10'), ex('incline-dumbbell-press', 3, '8-10'), ex('overhead-press', 3, '6-8'), ex('lateral-raise', 3, '12-15'), ex('rope-pushdown', 3, '10-12')] },
    2: { title: 'Rest', rest: true, note: 'Rest day. Next up: Pull.' },
    3: { title: 'Pull', focus: ['back', 'biceps'], rest: false,
         warmup: CARDIO.concat([wu('band-pull-apart', 2, '15'), wu('scapular-pull-up', 2, '8')]),
         exercises: [ex('barbell-row', 3, '8-10'), ex('lat-pulldown', 3, '8-10'), ex('seated-cable-row', 3, '10-12'), ex('barbell-curl', 3, '8-10'), ex('hammer-curl', 3, '10-12')] },
    4: { title: 'Rest', rest: true, note: 'Rest day. Next up: Legs.' },
    5: { title: 'Legs', focus: ['quads', 'hamstrings', 'glutes', 'calves'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '10'), wu('worlds-greatest-stretch', 2, '6')]),
         exercises: [ex('barbell-squat', 3, '6-8'), ex('romanian-deadlift', 3, '8-10'), ex('leg-press', 3, '10-12'), ex('lying-leg-curl', 3, '10-12'), ex('standing-calf-raise', 3, '12-15')] },
    6: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch.' },
    0: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch.' },
  };

  const DAYS_4 = {
    1: { title: 'Upper A', focus: ['chest', 'back', 'shoulders', 'biceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '12'), wu('band-pull-apart', 2, '12')]),
         exercises: [ex('barbell-bench-press', 3, '8-10'), ex('barbell-row', 3, '8-10'), ex('overhead-press', 3, '6-8'), ex('lat-pulldown', 3, '8-10'), ex('barbell-curl', 3, '8-10')] },
    2: { title: 'Lower A', focus: ['quads', 'hamstrings', 'glutes', 'calves'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '10'), wu('worlds-greatest-stretch', 2, '6')]),
         exercises: [ex('barbell-squat', 3, '6-8'), ex('romanian-deadlift', 3, '8-10'), ex('leg-press', 3, '10-12'), ex('lying-leg-curl', 3, '10-12'), ex('standing-calf-raise', 3, '12-15')] },
    3: { title: 'Rest', rest: true, note: 'Midweek rest. Upper B is tomorrow.' },
    4: { title: 'Upper B', focus: ['chest', 'back', 'shoulders', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '12'), wu('band-pull-apart', 2, '12')]),
         exercises: [ex('incline-dumbbell-press', 3, '8-10'), ex('seated-cable-row', 3, '8-10'), ex('lateral-raise', 3, '12-15'), ex('face-pull', 3, '12-15'), ex('rope-pushdown', 3, '10-12')] },
    5: { title: 'Lower B', focus: ['quads', 'hamstrings', 'glutes', 'abs'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '8'), wu('hip-flexor-stretch', 2, '30s')]),
         exercises: [ex('barbell-deadlift', 3, '5'), ex('dumbbell-lunge', 3, '8-10'), ex('hip-thrust', 3, '8-10'), ex('leg-extension', 3, '10-12'), ex('cable-crunch', 3, '12-15')] },
    6: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch.' },
    0: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch.' },
  };

  const DAYS_6 = {
    1: { title: 'Push A', focus: ['chest', 'shoulders', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '12'), wu('push-up', 2, '8')]),
         exercises: [ex('barbell-bench-press', 3, '8-10'), ex('incline-dumbbell-press', 3, '8-10'), ex('dumbbell-fly', 3, '10-12'), ex('overhead-press', 3, '6-8'), ex('rope-pushdown', 3, '10-12')] },
    2: { title: 'Pull A', focus: ['back', 'biceps'], rest: false,
         warmup: CARDIO.concat([wu('band-pull-apart', 2, '15'), wu('scapular-pull-up', 2, '8')]),
         exercises: [ex('barbell-row', 3, '8-10'), ex('lat-pulldown', 3, '8-10'), ex('seated-cable-row', 3, '10-12'), ex('barbell-curl', 3, '8-10'), ex('hammer-curl', 3, '10-12')] },
    3: { title: 'Legs A', focus: ['quads', 'hamstrings', 'glutes', 'calves'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '10'), wu('worlds-greatest-stretch', 2, '6')]),
         exercises: [ex('barbell-squat', 3, '6-8'), ex('romanian-deadlift', 3, '8-10'), ex('leg-press', 3, '10-12'), ex('lying-leg-curl', 3, '10-12'), ex('standing-calf-raise', 3, '12-15')] },
    4: { title: 'Push B', focus: ['chest', 'shoulders', 'triceps'], rest: false,
         warmup: CARDIO.concat([wu('arm-circles', 2, '12'), wu('push-up', 2, '8')]),
         exercises: [ex('incline-dumbbell-press', 3, '8-10'), ex('dumbbell-shoulder-press', 3, '8-10'), ex('lateral-raise', 3, '12-15'), ex('close-grip-bench', 3, '8-10'), ex('skullcrusher', 3, '8-10')] },
    5: { title: 'Pull B', focus: ['back', 'biceps', 'shoulders'], rest: false,
         warmup: CARDIO.concat([wu('band-pull-apart', 2, '12'), wu('scapular-pull-up', 2, '8')]),
         exercises: [ex('one-arm-dumbbell-row', 3, '8-10'), ex('pull-up', 3, '6-10'), ex('face-pull', 3, '12-15'), ex('incline-dumbbell-curl', 3, '8-10'), ex('concentration-curl', 3, '10-12')] },
    6: { title: 'Legs B', focus: ['quads', 'hamstrings', 'glutes', 'abs'], rest: false,
         warmup: CARDIO.concat([wu('bodyweight-squat', 2, '8'), wu('hip-flexor-stretch', 2, '30s')]),
         exercises: [ex('goblet-squat', 3, '8-10'), ex('dumbbell-lunge', 3, '8-10'), ex('hip-thrust', 3, '8-10'), ex('leg-extension', 3, '10-12'), ex('cable-crunch', 3, '12-15')] },
    0: { title: 'Rest', rest: true, note: 'Optional easy walk or stretch. Recover for Monday.' },
  };

  const PLANS = { 3: DAYS_3, 4: DAYS_4, 5: DAYS_5, 6: DAYS_6, 7: DAYS_7 };

  const DOW_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function defaultPlanDays() { return DEFAULT_PLAN_DAYS; }
  function validPlanDays() { return PLAN_LENGTHS.slice(); }
  function normalizePlanDays(n) {
    n = +n;
    return PLAN_LENGTHS.indexOf(n) >= 0 ? n : DEFAULT_PLAN_DAYS;
  }

  function imagePath(exOrId, frame) {
    const rec = typeof exOrId === 'string' ? EXERCISES[exOrId] : exOrId;
    if (!rec || !rec.image) return '';
    return dirOf(rec) + (frame == null ? '' : (frame + extOf(rec)));
  }
  function imagePathLg(exOrId, frame) {
    const rec = typeof exOrId === 'string' ? EXERCISES[exOrId] : exOrId;
    if (!rec || !rec.image) return '';
    return dirLgOf(rec) + (frame == null ? '' : (frame + extOf(rec)));
  }
  // rough minutes for a day: warm-up + per set (work ~45s + rest)
  function estimateMinutes(day, restSecs) {
    if (!day || day.rest) return 0;
    const rest = restSecs || 90;
    let secs = (day.warmup && day.warmup.length) ? 6 * 60 : 0;
    for (const e of day.exercises || []) secs += (+e.sets || 3) * (45 + rest);
    return Math.max(5, Math.round(secs / 60 / 5) * 5);
  }

  function hydrateItem(slot) {
    const base = EXERCISES[slot.id];
    if (!base) return null;
    return Object.assign({}, base, slot, {
      imageDir: dirOf(base),
      image0: dirOf(base) + '0' + extOf(base),
      image1: dirOf(base) + '1' + extOf(base),
      imageLg0: dirLgOf(base) + '0' + extOf(base),
      imageLg1: dirLgOf(base) + '1' + extOf(base),
      videos: (slot.videos != null ? slot.videos : base.videos) || [],
      cues: base.cues || [],
      mistakes: base.mistakes || [],
      muscles: base.muscles || [],
    });
  }

  function templateDay(planDays, weekday) {
    const days = PLANS[normalizePlanDays(planDays)];
    return days[weekday];
  }

  function applyCustom(tmpl, customDay) {
    if (!tmpl) return tmpl;
    const out = {
      title: tmpl.title,
      rest: !!tmpl.rest,
      recovery: !!tmpl.recovery,
      note: tmpl.note || '',
      focus: (tmpl.focus || []).slice(),
    };
    const wuSrc = (customDay && customDay.warmup) || tmpl.warmup || [];
    const exSrc = (customDay && customDay.exercises) || tmpl.exercises || [];
    if (customDay && customDay.title) out.title = customDay.title;
    if (customDay && customDay.note != null) out.note = customDay.note;
    if (customDay && typeof customDay.rest === 'boolean') out.rest = customDay.rest;
    if (customDay && typeof customDay.recovery === 'boolean') out.recovery = customDay.recovery; // v2.0.0 programs
    if (customDay && Array.isArray(customDay.focus)) out.focus = customDay.focus.slice(); // v2.0.0: [] = use the exercises' muscles
    out.warmup = wuSrc.map(hydrateItem).filter(Boolean);
    out.exercises = exSrc.map(hydrateItem).filter(Boolean);
    return out;
  }

  /**
   * Resolve a day's workout.
   * weekday: 0=Sun .. 6=Sat (Date#getDay)
   * custom: optional { [planDays]: { [weekday]: { exercises, warmup } } }
   */
  function planForWeekday(weekday, planDays, custom) {
    const pd = normalizePlanDays(planDays);
    const dow = ((+weekday) % 7 + 7) % 7;
    const tmpl = templateDay(pd, dow);
    const customDay = custom && custom[String(pd)] && (custom[String(pd)][String(dow)] || custom[String(pd)][dow]);
    const day = applyCustom(tmpl, customDay);
    day.weekday = dow;
    day.dayName = DOW_NAMES[dow];
    day.dayShort = DOW_SHORT[dow];
    day.planDays = pd;
    return day;
  }

  function weekPlan(planDays, custom) {
    // Monday-first week for display
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.map(d => planForWeekday(d, planDays, custom));
  }

  function libraryList() {
    return Object.keys(EXERCISES).map(k => EXERCISES[k]);
  }

  // v3.3.0: Posture & Stretch exercises also match their condition tags ("frozen shoulder", "tech neck", "sciatica"...).
  // Name / muscle / equipment matches work exactly as before; a tag match is added on top. Tag-only matches come after the name matches (best tag match first).
  function tagHit(e, q, words) {
    const t = e.tags; if (!t || !t.length || q.length < 3) return 0;
    if (t.some(x => x === q)) return 3;
    if (t.some(x => x.indexOf(q) >= 0)) return 2;
    if (words.length > 1 && words.every(w => t.some(x => x.indexOf(w) >= 0) || e.name.toLowerCase().indexOf(w) >= 0)) return 1;
    return 0;
  }
  function searchLibrary(q) {
    q = String(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const all = libraryList();
    if (!q) return all;
    const words = q.split(' ').filter(w => w.length >= 3);
    const plain = e =>
      e.name.toLowerCase().indexOf(q) >= 0 ||
      e.muscle.toLowerCase().indexOf(q) >= 0 ||
      (e.muscles || []).some(m => m.toLowerCase().indexOf(q) >= 0) ||
      (e.equipment || '').toLowerCase().indexOf(q) >= 0;
    const hits = [], tagOnly = [];
    for (const e of all) { if (plain(e)) hits.push(e); else { const sc = tagHit(e, q, words); if (sc) tagOnly.push([sc, e]); } }
    tagOnly.sort((a, b) => b[0] - a[0]); // stable: same score keeps library order
    return tagOnly.length ? hits.concat(tagOnly.map(x => x[1])) : hits;
  }
  /** v3.3.0: the condition tags of an exercise that match what was typed (for the "Good for" line) */
  function matchedTags(e, q) {
    q = String(q || '').trim().toLowerCase(); if (!e || !e.tags || q.length < 3) return [];
    const words = q.split(' ').filter(w => w.length >= 3);
    return e.tags.filter(t => t.indexOf(q) >= 0 || (words.length > 1 && words.every(w => t.indexOf(w) >= 0)));
  }

  function parseRepTarget(reps) {
    const s = String(reps == null ? '' : reps).trim();
    const m = s.match(/^(\d+)\s*[-–to]+\s*(\d+)/i);
    if (m) return { min: +m[1], max: +m[2], hold: false, timed: /s|min/i.test(s) };
    const n = s.match(/^(\d+)\s*(s|sec|secs|min|mins)?/i);
    if (n) return { min: +n[1], max: +n[1], hold: !!n[2], timed: !!n[2] };
    return { min: null, max: null, hold: false, timed: false };
  }

  // ---- plates, warm-up calculator, progressive overload (used by tests too) ----
  const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
  const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

  function platesFor(weight, unit, bar, plateList) { // v1.1.0: optional custom bar + plate list (your gym's plates)
    unit = unit === 'kg' ? 'kg' : 'lb';
    bar = bar == null ? (unit === 'kg' ? 20 : 45) : +bar;
    weight = +weight;
    const plates = Array.isArray(plateList) && plateList.length ? plateList.map(Number).filter(x => x > 0).sort((a, b) => b - a) : (unit === 'kg' ? KG_PLATES : LB_PLATES);
    if (!(weight >= 0)) return { error: 'Enter a weight', bar, unit, sides: [], leftover: 0 };
    if (weight < bar) return { error: 'Below bar weight', bar, unit, sides: [], leftover: weight };
    let each = (weight - bar) / 2;
    const sides = [];
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      const n = Math.floor((each + 1e-6) / p);
      if (n > 0) { sides.push({ weight: p, count: n }); each -= n * p; }
      each = Math.round(each * 1000) / 1000;
    }
    return { bar, unit, sides, leftover: Math.round(each * 100) / 100 };
  }

  function warmupSets(workWeight, unit) {
    unit = unit === 'kg' ? 'kg' : 'lb';
    const bar = unit === 'kg' ? 20 : 45;
    const step = unit === 'kg' ? 2.5 : 5;
    const rnd = w => Math.max(bar, Math.round(w / step) * step);
    const w = +workWeight;
    if (!(w > bar)) return [{ weight: bar, reps: 10, label: 'Bar' }];
    const out = [
      { weight: bar, reps: 10, label: 'Bar' },
      { weight: rnd(w * 0.4), reps: 5, label: '40%' },
      { weight: rnd(w * 0.6), reps: 3, label: '60%' },
      { weight: rnd(w * 0.8), reps: 2, label: '80%' },
    ];
    const seen = new Set();
    return out.filter(s => {
      if (s.weight >= w) return false;
      if (seen.has(s.weight) && s.label !== 'Bar') return false;
      seen.add(s.weight);
      return true;
    });
  }

  /**
   * lastSets: [{weight, reps}] from the previous session (working sets only).
   * target: '8-10' or a number. If every set hit the top of the range, suggest adding weight.
   */
  function overloadSuggestion(lastSets, target, unit) {
    if (!lastSets || !lastSets.length) return null;
    unit = unit === 'kg' ? 'kg' : 'lb';
    const step = unit === 'kg' ? 2.5 : 5;
    const t = (target && typeof target === 'object') ? target : parseRepTarget(target);
    const top = t.max;
    const weights = lastSets.map(s => +s.weight);
    const reps = lastSets.map(s => +s.reps);
    if (weights.some(x => !(x >= 0)) || reps.some(x => !(x >= 0))) return null;
    const lastW = weights[weights.length - 1];
    const allHitTop = top != null && reps.every(r => r >= top);
    const allHitMin = t.min != null && reps.every(r => r >= t.min);
    if (allHitTop) {
      const next = Math.round((lastW + step) / step) * step;
      return { kind: 'weight', weight: next, reps: t.min || top, message: 'All sets hit ' + top + ' — try ' + next + ' ' + unit + ' next.' };
    }
    if (allHitMin && top != null && top > t.min) {
      return { kind: 'reps', weight: lastW, reps: top, message: 'You hit the range. Push toward ' + top + ' reps, then add weight.' };
    }
    if (t.min != null) {
      return { kind: 'repeat', weight: lastW, reps: t.min, message: 'Repeat ' + lastW + ' ' + unit + ' and aim for ' + (t.min === top || top == null ? t.min : t.min + '–' + top) + ' reps.' };
    }
    return { kind: 'repeat', weight: lastW, reps: reps[reps.length - 1], message: 'Last time: ' + lastW + ' × ' + reps.join(', ') };
  }

  function lastSetsLabel(lastSets) {
    if (!lastSets || !lastSets.length) return '';
    return lastSets.map(s => s.weight + '×' + s.reps).join(', ');
  }

  const MUSCLE_GROUPS = [
    { id: 'chest', label: 'Chest', keys: ['chest'] },
    { id: 'shoulders', label: 'Shoulders', keys: ['shoulders'] },
    { id: 'triceps', label: 'Triceps', keys: ['triceps'] },
    { id: 'back', label: 'Back', keys: ['back', 'lats', 'mid-back', 'middle back', 'lower back', 'traps'] },
    { id: 'biceps', label: 'Biceps', keys: ['biceps', 'brachialis'] },
    { id: 'forearms', label: 'Forearms', keys: ['forearms'] }, // v2.0.0: its own group (was counted as biceps)
    { id: 'quads', label: 'Quads', keys: ['quads', 'quadriceps'] },
    { id: 'hamstrings', label: 'Hamstrings', keys: ['hamstrings'] },
    { id: 'glutes', label: 'Glutes', keys: ['glutes'] },
    { id: 'calves', label: 'Calves', keys: ['calves'] },
    { id: 'abs', label: 'Abs', keys: ['abs', 'abdominals', 'obliques', 'core'] },
  ];

  function muscleGroupOf(name) {
    const n = String(name || '').toLowerCase();
    for (let i = 0; i < MUSCLE_GROUPS.length; i++) {
      if (MUSCLE_GROUPS[i].keys.some(k => n.indexOf(k) >= 0)) return MUSCLE_GROUPS[i].id;
    }
    return null;
  }

  /**
   * sets: array of { exerciseId or muscles[], isPrimary? }
   * We accept hydrated exercises plus a set count.
   * entries: [{ muscles: ['Chest','Triceps'], count: 3 }]
   */
  function weeklyMuscleVolume(entries) {
    // v3.0.0: each set counts once per muscle group: 1 if the group is the lift's main muscle, ½ if it only helps
    // (before, a lift listing two muscles of the same group, e.g. "lats" + "middle back", counted 1.5 for one set).
    const vol = {}, pri = {}, hlp = {};
    MUSCLE_GROUPS.forEach(g => { vol[g.id] = 0; pri[g.id] = 0; hlp[g.id] = 0; });
    for (const e of entries || []) {
      const mus = e.muscles || [];
      const count = e.count || 0, seen = {};
      mus.forEach((m, i) => {
        const g = muscleGroupOf(m) || muscleGroupOf(e.muscle);
        if (!g) return;
        const role = i === 0 ? 1 : 0.5;
        if ((seen[g] || 0) >= role) return;
        seen[g] = role;
      });
      Object.keys(seen).forEach(g => { if (seen[g] === 1) { pri[g] += count; vol[g] += count; } else { hlp[g] += count; vol[g] += count * 0.5; } });
    }
    return MUSCLE_GROUPS.map(g => ({ id: g.id, label: g.label, sets: Math.round(vol[g.id] * 10) / 10, primary: pri[g.id], helper: hlp[g.id] }));
  }

  function replaceExercise(dayCustom, index, newId) {
    // dayCustom is a raw { exercises: [{id,sets,reps}], warmup }
    const out = {
      warmup: (dayCustom.warmup || []).map(s => Object.assign({}, s)),
      exercises: (dayCustom.exercises || []).map(s => Object.assign({}, s)),
    };
    if (!out.exercises[index] || !EXERCISES[newId]) return out;
    const prev = out.exercises[index];
    out.exercises[index] = { id: newId, sets: prev.sets, reps: prev.reps, videos: [], superset: prev.superset };
    return out;
  }

  function rawSlotsFromDay(day) {
    // Convert a hydrated or template day to custom storage shape
    const pack = arr => (arr || []).map(s => ({
      id: s.id, sets: s.sets, reps: s.reps, detail: s.detail, videos: s.videos || [], superset: s.superset,
    }));
    return { warmup: pack(day.warmup), exercises: pack(day.exercises), title: day.title, note: day.note, rest: day.rest };
  }

  return {
    EXERCISES, PLANS, PLAN_META, PLAN_LENGTHS, DOW_NAMES, DOW_SHORT, MUSCLE_GROUPS, DEFAULT_PLAN_DAYS,
    defaultPlanDays, validPlanDays, normalizePlanDays, planForWeekday, weekPlan, templateDay,
    hydrateItem, imagePath, imagePathLg, setImageSet, genderPicUrls, GENDER_PICS, estimateMinutes, libraryList, searchLibrary, matchedTags, isTimed, postureIds, POSTURE_SAFETY, POSTURE_HELP, MOBILITY_ROUTINES, parseRepTarget,
    platesFor, warmupSets, overloadSuggestion, lastSetsLabel, weeklyMuscleVolume, muscleGroupOf, movementOf, MOVE_LABEL,
    replaceExercise, rawSlotsFromDay, applyCustom,
    exerciseDetail, // v1.0.0
    libMeta, filterLibrary, alternativesFor, PROGRAMS, generateProgram, programWeekdays, LEVELS, EQUIP_LABEL, // v2.0.0
    patternOf, smartSwaps, PATTERN_LABEL, // v2.1.0
  };
});
