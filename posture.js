/* v3.3.0: Posture & Stretch group (mobility / pain relief). Additive data only: 15 new exercises + condition tags on 10 existing ones.
   Pictures: images/exercises-m|f/<id>/0|1.webp (same AI model + outfit as the rest of the library; see tools/gen_gender_pics.py).
   NEW row: { id, name, muscle, muscles, equipment, cues[], reps, timed, tags[], note }  (timed = logged as seconds held x sets)
   OVERLAY row: existing exercise id -> { tags[], timed?, reps? }  (keeps its own pictures and steps) */
(function (root) {
  'use strict';
  const SAFETY = 'Go gently. Stop if you feel sharp, pinching or shooting pain, numbness or tingling. If you have an injury or pain that does not settle, see a physio or doctor first.';
  const NEW = [
    // ---- Posture ----
    { id: 'wall-angels', name: 'Wall Angels', muscle: 'shoulders', muscles: ['Lower traps', 'Rotator cuff', 'Mid-back'], equipment: 'bodyweight', reps: '8-12',
      cues: ['Stand with your back, head and bum against a wall, feet a small step out. Gently flatten your lower back toward the wall.', 'Raise your arms to the sides with elbows bent 90°, backs of hands on the wall if you can.', 'Slowly slide your arms up the wall until they are straight overhead. Stay in a comfortable range.', 'Slide back down with control. Breathe normally and keep your ribs from flaring.'],
      note: 'If your hands or elbows leave the wall, just go as high as you can keep contact.',
      tags: ['posture', 'rounded shoulders', 'desk job', 'tech neck', 'upper back', 'shoulder mobility', 'shoulder pain', 'stiff shoulders', 'office worker', 'slouching', 'hunched back', 'warm up'] },
    { id: 'chin-tucks', name: 'Chin Tucks', muscle: 'shoulders', muscles: ['Deep neck flexors', 'Neck'], equipment: 'bodyweight', reps: '8-12',
      cues: ['Sit or stand tall, looking straight ahead, shoulders relaxed.', 'Without tilting your head down, glide your chin straight back as if making a double chin.', 'Hold about 3 to 5 seconds. You should feel a gentle stretch at the base of your skull.', 'Relax and repeat. Keep it small and easy.'],
      note: 'Do not push hard. If it makes arm tingling worse, stop and get it checked.',
      tags: ['tech neck', 'neck pain', 'text neck', 'forward head posture', 'stiff neck', 'neck ache', 'desk job', 'posture', 'headache from neck', 'office worker', 'phone neck', 'slouching'] },
    { id: 'scapular-squeezes', name: 'Scapular Squeezes', muscle: 'back', muscles: ['Mid-traps', 'Rhomboids'], equipment: 'bodyweight', reps: '10-15',
      cues: ['Stand or sit tall with arms relaxed at your sides, palms forward.', 'Gently draw your shoulder blades back and down, like putting them in your back pockets.', 'Hold 3 to 5 seconds without shrugging or arching your lower back.', 'Release slowly and repeat.'],
      note: 'The squeeze is small. Think "open the chest", not "pull as hard as you can".',
      tags: ['rounded shoulders', 'posture', 'desk job', 'upper back pain', 'hunched back', 'slouching', 'office worker', 'tech neck', 'shoulder blade pain', 'warm up'] },
    { id: 'prone-ytw', name: 'Prone Y-T-W Raises', muscle: 'back', muscles: ['Lower traps', 'Rear shoulders', 'Mid-back'], equipment: 'bodyweight', reps: '6-10',
      cues: ['Lie face down on a mat, forehead resting just off the floor, arms straight overhead in a Y with thumbs up.', 'Lift your arms a few centimetres, squeezing your shoulder blades. Lower with control.', 'Move arms out to a T (thumbs up) and lift. Then bend elbows into a W and lift.', 'One round of Y, T and W is one rep. Keep your neck long and do not arch your lower back.'],
      note: 'Use no weight at first. Small lifts are enough.',
      tags: ['rounded shoulders', 'posture', 'upper back', 'desk job', 'shoulder stability', 'shoulder blade', 'scapular control', 'hunched back', 'office worker', 'rotator cuff'] },
    // ---- Stretches ----
    { id: 'doorway-chest-stretch', name: 'Doorway Chest Stretch', muscle: 'chest', muscles: ['Chest', 'Front shoulders'], equipment: 'other', reps: '30s', timed: true,
      cues: ['Stand in a doorway and rest your forearms on the frame, elbows bent about 90° at shoulder height or a little lower.', 'Step one foot forward and gently lean your chest through until you feel a stretch across the front of your chest.', 'Keep your ribs down and your neck relaxed. Breathe slowly.', 'Hold, then step back to release.'],
      note: 'A mild stretch is plenty. Do not let your shoulders pinch or shrug.',
      tags: ['rounded shoulders', 'tight chest', 'posture', 'desk job', 'shoulder pain', 'stiff shoulders', 'hunched back', 'office worker', 'cool down', 'pec stretch'] },
    { id: 'cat-cow', name: 'Cat-Cow', muscle: 'back', muscles: ['Spine', 'Lower back', 'Mid-back'], equipment: 'bodyweight', reps: '8-12',
      cues: ['Start on hands and knees: wrists under shoulders, knees under hips.', 'Breathe in: let your belly drop, lift your chest and look slightly forward (cow).', 'Breathe out: round your back up toward the ceiling and tuck your chin (cat).', 'Move slowly with your breath through a comfortable range.'],
      note: 'Pad your knees if they are sore. Skip any end range that pinches.',
      tags: ['lower back pain', 'back stiffness', 'stiff back', 'spine mobility', 'desk job', 'morning stiffness', 'posture', 'warm up', 'back ache', 'mobility', 'pain relief'] },
    { id: 'thoracic-rotation', name: 'Thoracic Rotation (Open Book)', muscle: 'back', muscles: ['Mid-back', 'Spine', 'Shoulders'], equipment: 'bodyweight', reps: '8-10',
      cues: ['Start on hands and knees. Put one hand behind your head.', 'Bring that elbow down toward the opposite arm, rounding slightly.', 'Rotate and open that elbow up toward the ceiling, following it with your eyes. Turn from your upper back, not your lower back.', 'Return and repeat, then switch sides.'],
      note: 'Keep hips square. Move only as far as feels easy.',
      tags: ['upper back stiffness', 'stiff upper back', 'posture', 'desk job', 'rounded shoulders', 'mid back pain', 'spine mobility', 'shoulder mobility', 'office worker', 'hunched back', 'warm up', 'mobility'] },
    { id: 'upper-trap-neck-stretch', name: 'Upper Trap / Neck Stretch', muscle: 'shoulders', muscles: ['Upper traps', 'Neck'], equipment: 'bodyweight', reps: '30s', timed: true,
      cues: ['Sit or stand tall. Let your left arm hang down relaxed (or hold the seat).', 'Tilt your right ear toward your right shoulder until you feel a gentle stretch on the left side of your neck.', 'For a little more, rest your right hand lightly on your head. Do not pull.', 'Hold and breathe, then switch sides.'],
      note: 'Never yank on your head or neck. Stop if you feel tingling in your arm.',
      tags: ['neck pain', 'stiff neck', 'tech neck', 'neck ache', 'sore neck', 'tight shoulders', 'trap tension', 'desk job', 'office worker', 'tension headache', 'upper trap', 'cool down', 'pain relief'] },
    { id: 'figure-4-glute-stretch', name: 'Figure-4 Glute Stretch', muscle: 'glutes', muscles: ['Glutes', 'Piriformis', 'Hips'], equipment: 'bodyweight', reps: '30s', timed: true,
      cues: ['Lie on your back with knees bent and feet flat.', 'Cross your right ankle over your left thigh, just above the knee, so your legs make a 4.', 'Lift your left foot and hold behind your left thigh, pulling it gently toward your chest until you feel a stretch in your right glute.', 'Hold and breathe, then switch sides.'],
      note: 'Keep your head and shoulders relaxed on the floor. A mild stretch only.',
      tags: ['sciatica', 'sciatic nerve', 'piriformis', 'glute tightness', 'tight hips', 'hip tightness', 'lower back pain', 'tight glutes', 'buttock pain', 'desk job', 'runner', 'hip pain', 'cool down', 'pain relief'] },
    // ---- Shoulder rehab / mobility ----
    { id: 'pendulum-swings', name: 'Pendulum Swings', muscle: 'shoulders', muscles: ['Shoulder joint', 'Rotator cuff'], equipment: 'bodyweight', reps: '30s', timed: true,
      cues: ['Stand beside a chair or table. Rest your good hand on it and lean forward a little.', 'Let the sore arm hang down loose, like a rope.', 'Use your body, not your arm, to rock the arm in small circles, then forward and back, then side to side.', 'Keep the arm relaxed the whole time. Do a minute or so each way.'],
      note: 'This is a gentle warm-up for stiff or sore shoulders. Keep the circles small and pain-free.',
      tags: ['frozen shoulder', 'adhesive capsulitis', 'shoulder pain', 'stiff shoulder', 'shoulder rehab', 'rotator cuff', 'shoulder mobility', 'after shoulder injury', 'pain relief', 'warm up', 'shoulder impingement'] },
    { id: 'wall-finger-walks', name: 'Wall Finger Walks', muscle: 'shoulders', muscles: ['Shoulder joint', 'Rotator cuff'], equipment: 'bodyweight', reps: '8-10',
      cues: ['Stand facing a wall, about an arm\'s length away. Place the fingertips of your sore arm on the wall at waist or chest height.', 'Slowly walk your fingers up the wall, as high as is comfortable.', 'Pause at the top, then slowly walk them back down.', 'Step a little closer to the wall as you get more range.'],
      note: 'Raise only to a mild stretch. Do not hike your shoulder up toward your ear.',
      tags: ['frozen shoulder', 'adhesive capsulitis', 'shoulder pain', 'stiff shoulder', 'shoulder rehab', 'overhead reach', 'shoulder mobility', 'cannot lift arm', 'rotator cuff', 'shoulder impingement', 'pain relief'] },
    { id: 'towel-stretch-behind-back', name: 'Towel Stretch Behind the Back', muscle: 'shoulders', muscles: ['Shoulder joint', 'Rotator cuff', 'Triceps'], equipment: 'other', reps: '30s', timed: true,
      cues: ['Hold a small towel in your good hand and drape it over that shoulder, so it hangs down your back.', 'Reach your sore arm up behind your lower back and grab the bottom end of the towel.', 'Use the top hand to gently pull the towel up, so the lower hand slides up your back.', 'Hold a mild stretch, then relax. Switch sides if you like.'],
      note: 'Let the good arm do the work. Never force the sore arm up.',
      tags: ['frozen shoulder', 'adhesive capsulitis', 'shoulder pain', 'stiff shoulder', 'internal rotation', 'cannot reach behind back', 'shoulder rehab', 'shoulder mobility', 'pain relief', 'cool down'] },
    { id: 'cross-body-shoulder-stretch', name: 'Cross-Body Shoulder Stretch', muscle: 'shoulders', muscles: ['Rear shoulders', 'Upper back'], equipment: 'bodyweight', reps: '30s', timed: true,
      cues: ['Stand tall. Bring one arm straight across your chest at shoulder height.', 'Hook your other forearm around it just above the elbow and gently pull it closer to your chest.', 'Keep your shoulders down and your chest facing forward.', 'Hold, breathe, then switch arms.'],
      note: 'Pull the elbow, not the wrist. Stop if you feel pinching at the front of the shoulder.',
      tags: ['shoulder pain', 'stiff shoulder', 'tight shoulders', 'frozen shoulder', 'shoulder mobility', 'rear delt', 'posture', 'desk job', 'upper back', 'cool down', 'pain relief'] },
    { id: 'external-rotation-stick', name: 'Stick External Rotation', muscle: 'shoulders', muscles: ['Rotator cuff', 'Shoulder joint'], equipment: 'other', reps: '10-12',
      cues: ['Stand or lie on your back holding a broomstick in both hands, elbows bent 90° and tucked at your sides (a towel under the elbow helps).', 'Use your good hand to push the stick sideways so the sore arm\'s forearm swings outward, away from your body.', 'Go only to a mild stretch, hold a second, then bring it back.', 'Keep your elbow tucked and your body still.'],
      note: 'Stay in a pain-free range. This is for gaining range, not strength.',
      tags: ['frozen shoulder', 'adhesive capsulitis', 'shoulder pain', 'stiff shoulder', 'rotator cuff', 'external rotation', 'shoulder rehab', 'shoulder mobility', 'cannot turn arm out', 'pain relief', 'shoulder impingement'] },
    { id: 'sleeper-stretch', name: 'Sleeper Stretch', muscle: 'shoulders', muscles: ['Rear shoulder capsule', 'Rotator cuff'], equipment: 'bodyweight', reps: '30s', timed: true,
      cues: ['Lie on the side of the sore shoulder, a pillow under your head. Bring that elbow in front of you at shoulder height, forearm pointing up.', 'Use your other hand to gently press the wrist of the sore arm toward the floor.', 'Stop at a mild stretch at the back of the shoulder. Keep your shoulder blade resting on the floor.', 'Hold, breathe, then release.'],
      note: 'This one can pinch. Press very lightly and stop if it hurts at the front of the shoulder.',
      tags: ['frozen shoulder', 'adhesive capsulitis', 'shoulder pain', 'stiff shoulder', 'shoulder impingement', 'posterior shoulder tightness', 'throwing shoulder', 'rotator cuff', 'shoulder rehab', 'shoulder mobility'] },
  ];
  // Existing exercises that belong in the Posture & Stretch group too (they keep their own steps and pictures).
  const OVERLAY = {
    'face-pull': { tags: ['rounded shoulders', 'posture', 'desk job', 'upper back', 'rear delts', 'shoulder health', 'tech neck', 'shoulder pain', 'office worker'] },
    'band-pull-apart': { tags: ['rounded shoulders', 'posture', 'desk job', 'upper back', 'shoulder health', 'shoulder mobility', 'warm up', 'office worker', 'slouching'] },
    'dead-bug': { tags: ['lower back pain', 'core control', 'posture', 'back ache', 'desk job', 'spine stability', 'pain relief'] },
    'glute-bridge': { tags: ['lower back pain', 'tight hips', 'hip tightness', 'desk job', 'glute activation', 'posture', 'sitting all day', 'back ache', 'sciatica'] },
    'childs-pose': { tags: ['lower back pain', 'back stiffness', 'stress', 'relax', 'mid back', 'sciatica', 'back ache', 'cool down', 'pain relief'], timed: true },
    'cat-stretch': { tags: ['lower back pain', 'back stiffness', 'spine mobility', 'cat cow', 'warm up', 'back ache'] },
    'hip-flexor-stretch': { tags: ['hip tightness', 'tight hips', 'tight hip flexors', 'lower back pain', 'desk job', 'sitting all day', 'posture', 'runner', 'cool down', 'pain relief'], timed: true },
    'hamstring-stretch': { tags: ['tight hamstrings', 'lower back pain', 'sciatica', 'hamstring', 'desk job', 'runner', 'cool down', 'flexibility', 'back ache'], timed: true },
    'external-rotation-with-band': { tags: ['frozen shoulder', 'shoulder pain', 'rotator cuff', 'shoulder rehab', 'shoulder impingement', 'rotator cuff exercise', 'shoulder health', 'external rotation', 'posture'] },
    'knee-across-body-stretch': { tags: ['sciatica', 'glute tightness', 'tight hips', 'hip tightness', 'lower back pain', 'piriformis', 'back ache', 'cool down', 'pain relief'], timed: true },
  };
  // Quick "help me with..." chips in the Library (what to type in the search)
  const HELP = [['Frozen shoulder', 'frozen shoulder'], ['Shoulder pain', 'shoulder pain'], ['Neck pain', 'neck pain'], ['Tech neck', 'tech neck'], ['Rounded shoulders', 'rounded shoulders'], ['Lower back', 'lower back pain'], ['Hips', 'hip tightness'], ['Sciatica', 'sciatica'], ['Desk job', 'desk job']];

  // v3.3.2: short ready-made Mobility & Recovery routines (~5 min, 4–6 moves from this group).
  const ROUTINES = [
    { id: 'frozen-shoulder', name: 'Frozen shoulder', blurb: 'Gentle range for a stiff, sore shoulder.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'pendulum-swings', sets: 2, reps: '30s' },
        { id: 'wall-finger-walks', sets: 2, reps: '8-10' },
        { id: 'cross-body-shoulder-stretch', sets: 2, reps: '30s' },
        { id: 'towel-stretch-behind-back', sets: 2, reps: '30s' },
        { id: 'external-rotation-stick', sets: 2, reps: '10-12' },
        { id: 'sleeper-stretch', sets: 2, reps: '30s' }
      ] },
    { id: 'neck-tech-neck', name: 'Neck & tech neck', blurb: 'Ease a tight neck from phones and screens.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'chin-tucks', sets: 2, reps: '8-12' },
        { id: 'upper-trap-neck-stretch', sets: 2, reps: '30s' },
        { id: 'doorway-chest-stretch', sets: 2, reps: '30s' },
        { id: 'scapular-squeezes', sets: 2, reps: '10-15' },
        { id: 'wall-angels', sets: 2, reps: '8-12' },
        { id: 'thoracic-rotation', sets: 2, reps: '8-10' }
      ] },
    { id: 'lower-back', name: 'Lower back', blurb: 'Loosen a stiff or achy lower back.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'cat-cow', sets: 2, reps: '8-12' },
        { id: 'childs-pose', sets: 2, reps: '30s' },
        { id: 'dead-bug', sets: 2, reps: '8-10' },
        { id: 'glute-bridge', sets: 2, reps: '10-12' },
        { id: 'hip-flexor-stretch', sets: 2, reps: '30s' },
        { id: 'knee-across-body-stretch', sets: 2, reps: '30s' }
      ] },
    { id: 'hips', name: 'Hips', blurb: 'Open tight hips after sitting.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'glute-bridge', sets: 2, reps: '10-12' },
        { id: 'hip-flexor-stretch', sets: 2, reps: '30s' },
        { id: 'figure-4-glute-stretch', sets: 2, reps: '30s' },
        { id: 'hamstring-stretch', sets: 2, reps: '30s' },
        { id: 'knee-across-body-stretch', sets: 2, reps: '30s' },
        { id: 'cat-cow', sets: 2, reps: '8-12' }
      ] },
    { id: 'desk-posture', name: 'Desk posture', blurb: 'Undo a day at the desk.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'chin-tucks', sets: 2, reps: '8-12' },
        { id: 'doorway-chest-stretch', sets: 2, reps: '30s' },
        { id: 'scapular-squeezes', sets: 2, reps: '10-15' },
        { id: 'wall-angels', sets: 2, reps: '8-12' },
        { id: 'thoracic-rotation', sets: 2, reps: '8-10' },
        { id: 'hip-flexor-stretch', sets: 2, reps: '30s' }
      ] },
    { id: 'rounded-shoulders', name: 'Rounded shoulders', blurb: 'Open the chest and wake the upper back.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'doorway-chest-stretch', sets: 2, reps: '30s' },
        { id: 'band-pull-apart', sets: 2, reps: '12-15' },
        { id: 'wall-angels', sets: 2, reps: '8-12' },
        { id: 'scapular-squeezes', sets: 2, reps: '10-15' },
        { id: 'prone-ytw', sets: 2, reps: '6-10' },
        { id: 'thoracic-rotation', sets: 2, reps: '8-10' }
      ] },
    { id: 'sciatica', name: 'Sciatica', blurb: 'Easy moves for a tight hip and nerve.', mins: 5, icon: 'stretch',
      moves: [
        { id: 'childs-pose', sets: 2, reps: '30s' },
        { id: 'cat-cow', sets: 2, reps: '8-12' },
        { id: 'figure-4-glute-stretch', sets: 2, reps: '30s' },
        { id: 'hamstring-stretch', sets: 2, reps: '30s' },
        { id: 'knee-across-body-stretch', sets: 2, reps: '30s' },
        { id: 'glute-bridge', sets: 2, reps: '10-12' }
      ] }
  ];
  const api = { NEW, OVERLAY, HELP, SAFETY, ROUTINES };

  if (typeof module === 'object' && module.exports) module.exports = api; else root.LLPosture = api;
})(typeof self !== 'undefined' ? self : this);
