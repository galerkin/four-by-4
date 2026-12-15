// Form guides for the built-in strength exercises, distilled from the first YouTube result for each
// exercise (captions/description). target = prime movers (red), spine/joint = posture cues (green).
export interface ExerciseGuide { target: string; spine: string; joint: string; steps: readonly [string, string, string] }
export type GuideId =
  | 'd1-ohp' | 'd1-pullup' | 'd1-dip' | 'd1-lat-raise' | 'd1-oh-tri' | 'd1-preacher'
  | 'd2-bss' | 'd2-hyperext' | 'd2-leg-ext' | 'd2-calf' | 'd2-rev-crunch'
  | 'd3-lying-raise' | 'd3-row' | 'd3-incline' | 'd3-incline-curl' | 'd3-lying-tri'
  | 'd4-pendulum' | 'd4-leg-curl' | 'd4-pulldown' | 'd4-hammer' | 'd4-rope' | 'd4-cable-crunch'

export const EXERCISE_GUIDES_KO: Record<GuideId, ExerciseGuide> = {
  'd1-ohp': { target: '전면 삼각근 · 삼두근 (보조: 상부 승모근)', spine: '허리를 꺾지 말고 몸통을 곧게 세워요', joint: '시작 자세에서 손목을 팔꿈치 바로 위에 둬요', steps: [
    '어깨너비보다 조금 넓게 잡고 바를 쇄골 앞 윗가슴에 얹어요. 발은 어깨너비로 벌려요.',
    '복부와 엉덩이에 힘을 주고 바를 어깨 위로 수직으로 밀어요. 바가 얼굴을 지날 때만 머리를 살짝 피해요.',
    '바를 앞으로 밀거나 팔꿈치를 과하게 벌리지 않아요. 허리를 꺾거나 머리를 너무 내밀지 않아요.'] },
  'd1-pullup': { target: '광배근 · 이두근', spine: '등의 아치를 유지하고 몸이 흔들리지 않게 해요', joint: '팔꿈치를 몸통 쪽 아래로, 살짝 뒤를 향해 당겨요', steps: [
    '손등이 얼굴을 향하게 어깨너비나 조금 넓게 잡아요. 견갑골을 아래와 뒤로 당겨요.',
    '팔꿈치를 몸통 쪽으로 당겨 턱이 바 위로 올라오게 해요. 내려올 때는 3~4초 동안 천천히 버텨요.',
    '복부에 힘을 주고 반동을 막아요. 몸이 흔들리거나 가동 범위가 줄어들면 세트를 마쳐요.'] },
  'd1-dip': { target: '가슴 · 전면 삼각근 · 삼두근', spine: '척추를 중립으로 두고 상체 기울기를 일정하게 유지해요', joint: '팔꿈치를 모으고 약 90°까지 편안한 깊이로 내려가요', steps: [
    '바를 잡고 팔을 펴요. 견갑골을 내리고 복부에 힘을 준 채 상체를 살짝 앞으로 기울여요.',
    '무릎을 엉덩이 아래에 두고 팔꿈치를 굽혀 내려가요. 바를 아래로 밀며 올라와 팔을 펴요.',
    '내려가면서 상체를 더 숙이지 않아요. 깊이는 어깨가 편한 범위로만 조절해요.'] },
  'd1-lat-raise': { target: '측면 삼각근', spine: '가슴을 패드에 붙여 상체를 고정해요', joint: '팔꿈치로 들어 올리고, 어깨 높이에서 멈춰요', steps: [
    '자연스럽게 움직이도록 좌석 높이를 맞추고, 발을 바닥에 둔 채 가슴을 패드에 붙여요.',
    '팔꿈치로 들어 올린다고 생각하며 어깨 높이까지 올리고, 천천히 내려요.',
    '너무 높이 들어 어깨를 으쓱하지 않아요. 짧은 반동이나 무게가 부딪히는 동작은 피해요.'] },
  'd1-oh-tri': { target: '삼두근 (장두 중심)', spine: '갈비뼈를 골반 위에 두고 허리가 꺾이지 않게 해요', joint: '팔꿈치를 귀 옆에 고정하고 앞을 향하게 해요', steps: [
    '풀리를 엉덩이 높이에 맞추고 로프를 잡은 채 기구를 등지고 서요. 한 발을 앞으로 내딛고 손은 머리 뒤에 둬요.',
    '팔꿈치를 고정한 채 위쪽과 살짝 앞쪽으로 팔을 펴요. 1초간 조인 뒤 천천히 머리 뒤로 내려요.',
    '팔꿈치를 옆으로 벌리거나 허리를 과하게 젖히지 않아요. 팔꿈치를 꺾어 잠그지 않아요.'] },
  'd1-preacher': { target: '이두근', spine: '등에 힘을 주고 어깨가 앞으로 처지지 않게 해요', joint: '전완이 수직이 되기 직전에 멈춰요', steps: [
    '다리를 단단히 두고 엉덩이에 힘을 준 채 뒤로 앉아요. 위팔을 패드에 밀착해요.',
    '바를 천천히 올려 전완이 수직이 되기 직전에 멈추고 이두근을 조여요. 끝까지 천천히 내려요.',
    '맨 위에서 팔을 세워 쉬지 않아요. 어깨가 처질 만큼 무거운 무게는 피해요.'] },
  'd2-bss': { target: '앞다리 대퇴사두근 · 둔근', spine: '복부에 힘을 주고 상체를 곧게 세워요', joint: '앞다리 무릎을 중심으로 굽혀 수직으로 내려가요', steps: [
    '뒷발을 벤치에 올리고, 앞발을 멀리 뻗어 바닥에 고정한 뒤 덤벨을 들어요.',
    '상체를 세운 채 앞다리 중심으로 내려갔다가 앞발로 밀며 올라와요.',
    '대부분의 힘을 앞다리에 실어요. 정해진 횟수를 마치면 반대쪽도 해요.'] },
  'd2-hyperext': { target: '햄스트링 · 둔근 (척추기립근은 몸통 고정)', spine: '척추는 중립, 고관절로만 접어요', joint: '패드를 고관절 접히는 높이에 맞춰요', steps: [
    '패드를 고관절 접히는 높이에 맞추고, 원판을 가슴에 안아요.',
    '엉덩이를 뒤로 밀며 고관절로 접어 내려가고, 햄스트링과 둔근으로 올라와요.',
    '올라올 때 허리를 과하게 젖히지 말고, 몸이 일직선이 되면 멈춰요.'] },
  'd2-leg-ext': { target: '대퇴사두근', spine: '등을 등받이에 붙이고 손잡이를 잡아 고정해요', joint: '무릎 90°에서 시작해 완전히 펴요', steps: [
    '등을 등받이에 붙이고 무릎을 90°로 굽혀요. 패드는 정강이 아래쪽 앞에 둬요.',
    '대퇴사두근으로 다리를 끝까지 펴고 1초간 조인 뒤 천천히 내려요.',
    '양옆 손잡이를 잡고 몸이 들리거나 흔들리지 않게 해요.'] },
  'd2-calf': { target: '종아리', spine: '견갑골을 모으고 바를 목이 아닌 어깨 뒤쪽에 얹어요', joint: '아래에선 발목을 충분히 접고, 위에선 발끝으로 끝까지 올라가요', steps: [
    '낮은 스텝 끝에 발 앞부분을 걸치고 바를 어깨 뒤쪽에 얹은 뒤 잠금을 풀어요.',
    '뒤꿈치를 천천히 내려 종아리를 늘리고 잠시 멈춘 뒤, 발 앞부분으로 밀어 최대한 높이 올라가요.',
    '반동 없이 천천히 움직여요. 끝나면 바를 고리에 건 뒤 내려와요.'] },
  'd2-rev-crunch': { target: '하복부', spine: '복근으로 골반과 허리를 벤치에서 말아 올려요', joint: '무릎을 굽힌 채 다리를 상체와 약 90°로 들어요', steps: [
    '벤치에 바로 누워 머리 뒤 손잡이를 잡아요. 무릎을 굽혀 다리를 상체와 90°로 들어요.',
    '복근을 수축해 골반과 허리를 들어 올리며 무릎을 가슴 쪽으로 말아요.',
    '천천히 내려 허리가 벤치에 살짝 닿게 하고, 반복 내내 복근 긴장을 유지해요.'] },
  'd3-lying-raise': { target: '측면 삼각근', spine: '동작 내내 등을 바닥이나 패드에 붙여요', joint: '팔꿈치를 살짝 굽힌 각도를 그대로 유지해요', steps: [
    '반대편 아래 케이블 손잡이를 잡고 등을 대고 누워요.',
    '팔꿈치 각도를 유지한 채 팔을 옆으로 크게 들어 올렸다 천천히 돌아와요.',
    '등이 떨어지거나 어깨가 으쓱하지 않게 해요. 승모근 개입을 줄이는 변형이에요.'] },
  'd3-row': { target: '광배근 · 등 상부', spine: '가슴을 패드에 붙이고 척추를 중립으로 유지해요', joint: '팔을 다 편 데서 시작해 팔꿈치를 몸 가까이 붙여 당겨요', steps: [
    '팔을 충분히 뻗어 손잡이를 잡을 수 있게 좌석을 맞추고 가슴을 패드에 대요.',
    '손잡이를 몸 쪽으로 수평으로 당기며 날개뼈를 모아요. 잠깐 멈춘 뒤 천천히 돌아가요.',
    '가슴이 패드에서 떨어지거나 상체 반동으로 당기지 않아요.'] },
  'd3-incline': { target: '윗가슴 · 전면 삼각근 · 삼두근', spine: '갈비뼈를 내리고 허리를 벤치에 붙여요', joint: '아래 지점에서 손목이 팔꿈치 바로 위에 오게 해요', steps: [
    '벤치를 30~45°로 맞추고 발로 바닥을 눌러요. 갈비뼈를 내려 몸통을 안정시켜요.',
    '덤벨을 가슴 바깥쪽까지 천천히 내려 잠깐 멈춘 뒤, 가슴을 조이며 어깨 위로 밀어요.',
    '허리를 과하게 젖히거나 날개뼈가 벤치에서 들리지 않게 해요.'] },
  'd3-incline-curl': { target: '이두근 (장두 중심)', spine: '등을 벤치에 기대고 목은 편하게 둬요', joint: '팔꿈치를 앞으로 보내지 말고 제자리에서 굽혀요', steps: [
    '등을 기댔을 때 팔이 바닥으로 수직으로 늘어지도록 벤치 각도를 맞춰요.',
    '손바닥을 위로 돌리며 컬하고, 천천히 끝까지 내려요.',
    '처음부터 팔꿈치를 앞으로 밀지 않아요. 마지막에만 살짝 드는 정도는 괜찮아요.'] },
  'd3-lying-tri': { target: '삼두근', spine: '날개뼈와 엉덩이를 벤치에 붙이고 발을 바닥에 둬요', joint: '팔꿈치를 머리 뒤쪽에 고정해요', steps: [
    '벤치에 누워 발을 바닥에 고정하고, 엄지로 덤벨을 감싸 잡아요.',
    '위팔을 고정한 채 팔꿈치만 굽혀 머리 옆으로 내렸다가, 끝까지 펴며 삼두근을 조여요.',
    '날개뼈와 엉덩이가 떨어지지 않게 해요. 팔꿈치가 흔들리면 보조를 받아요.'] },
  'd4-pendulum': { target: '대퇴사두근 · 둔근 (보조: 햄스트링·종아리)', spine: '등과 어깨를 패드에 계속 붙이고 고개를 들어요', joint: '무릎 각도가 90°보다 조금 작아질 때까지 내려가요', steps: [
    '등과 어깨를 패드에 대고 발을 어깨너비로, 발끝은 살짝 바깥으로 둬요. 안전 레버를 풀어요.',
    '숨을 들이마시며 천천히 내려가고, 내쉬면서 뒤꿈치로 발판을 밀어 올라와요.',
    '등이 패드에서 떨어지지 않게 하고, 올라와서 무릎을 잠그지 않아요.'] },
  'd4-leg-curl': { target: '햄스트링', spine: '등받이에 기대 앉고 시선은 정면에 둬요', joint: '무릎을 기계 회전축과 나란히 맞춰요', steps: [
    '아래 패드를 발목 바로 위에, 위 패드는 허벅지에 단단히 맞춰요.',
    '다리를 아래로 당겨 허벅지 뒤를 조이고, 천천히 돌아오며 무릎을 펴요.',
    '가벼운 무게로 시작하고 반동 없이 전체 가동 범위를 써요.'] },
  'd4-pulldown': { target: '광배근 (보조: 삼두근 장두)', spine: '척추 중립을 유지하고 엉덩이를 살짝 뒤로 빼요', joint: '팔꿈치를 살짝 굽힌 각도로 고정해요', steps: [
    '케이블에서 몇 걸음 떨어져 서서 엉덩이를 살짝 빼고, 팔을 살짝 굽힌 채 바를 잡아요.',
    '팔꿈치 각도를 유지한 채 바를 엉덩이 쪽으로 내려 가볍게 닿게 해요. 올라갈 때는 끝까지 늘려요.',
    '팔꿈치를 굽혀 당기거나 상체 반동을 쓰지 않아요.'] },
  'd4-hammer': { target: '이두근 · 전완근', spine: '복부에 힘을 주고 어깨를 뒤로 둬요', joint: '팔꿈치를 몸 옆에 붙여 위팔을 고정해요', steps: [
    '발을 어깨너비로 벌리고 손바닥이 마주 보게 덤벨을 몸 옆에 들어요.',
    '위팔을 고정한 채 손바닥 방향을 유지하며 어깨 높이까지 들어 올려요.',
    '몸을 흔들지 말고 천천히 내려요.'] },
  'd4-rope': { target: '삼두근', spine: '복부에 힘을 주고 가슴을 펴 어깨를 뒤로 둬요', joint: '팔꿈치를 동작 내내 몸 옆에 고정해요', steps: [
    '케이블에서 한두 걸음 떨어져 로프를 잡고 팔꿈치를 몸 옆에 붙여요.',
    '로프를 아래로 누르며 양옆으로 벌리고, 아래에서 삼두근을 조인 뒤 돌아와요.',
    '어깨가 말리거나 팔꿈치가 들리지 않게 해요. 반동이 필요하면 무게를 줄여요.'] },
  'd4-cable-crunch': { target: '복근', spine: '고관절이 아닌 복근으로 몸통을 둥글게 말아요', joint: '고관절 위치를 고정해요', steps: [
    '높은 도르래 아래에 무릎을 꿇고 로프를 잡아 손을 얼굴 옆에 둬요.',
    '엉덩이를 고정한 채 숨을 내쉬며 몸통을 말아 팔꿈치를 허벅지 쪽으로 내려요.',
    '엉덩이를 뒤로 빼며 접지 말고, 천천히 돌아와요.'] },
}

export const EXERCISE_GUIDES_EN: Record<GuideId, ExerciseGuide> = {
  'd1-ohp': { target: 'Front delts · Triceps (assisted by upper traps)', spine: 'Stay upright without arching your lower back', joint: 'Start with your wrists stacked directly above your elbows', steps: [
    'Grip slightly wider than shoulders and rest the bar on your upper chest. Feet shoulder-width apart.',
    'Brace your abs and glutes and press straight up over your shoulders. Move your head only to clear the bar.',
    'Don’t press forward or flare your elbows. Don’t arch your lower back or push your head too far forward.'] },
  'd1-pullup': { target: 'Lats · Biceps', spine: 'Keep a slight back arch and don’t swing', joint: 'Drive your elbows down to your sides, slightly behind you', steps: [
    'Take an overhand grip at or just outside shoulder width. Draw your shoulder blades down and back.',
    'Pull your elbows toward your torso until your chin clears the bar. Lower over 3–4 seconds.',
    'Keep your core tight. End the set when you start swinging or shortening the range.'] },
  'd1-dip': { target: 'Chest · Front delts · Triceps', spine: 'Neutral spine with a steady forward lean', joint: 'Keep elbows tucked and lower to about 90°', steps: [
    'Straighten your arms on the bars. Depress your shoulder blades, brace, and lean slightly forward.',
    'Keep knees under hips and bend your elbows to descend. Press the bars down to rise.',
    'Don’t lean further as you go down. Only go as deep as your shoulders are comfortable.'] },
  'd1-lat-raise': { target: 'Side delts', spine: 'Press your chest into the pad to stay still', joint: 'Lead with your elbows and stop at shoulder height', steps: [
    'Set the seat for a natural range, plant your feet and press your chest into the pad.',
    'Think of lifting through your elbows up to shoulder height, then lower slowly.',
    'Don’t lift so high that you shrug. Avoid short bouncing reps or banging the weights.'] },
  'd1-oh-tri': { target: 'Triceps (long head)', spine: 'Stack your ribs over your hips; don’t arch', joint: 'Keep elbows pinned beside your ears, pointing forward', steps: [
    'Set the pulley at hip height, hold the rope and face away. Split your stance, hands behind your head.',
    'Keep elbows still and extend up and slightly forward. Squeeze for a second, then lower slowly.',
    'Don’t flare your elbows or overarch your lower back. Don’t snap the elbows into lockout.'] },
  'd1-preacher': { target: 'Biceps', spine: 'Keep your back engaged; don’t let your shoulders slump', joint: 'Stop just before the forearm is vertical', steps: [
    'Plant your legs, engage your glutes and sit back. Keep your upper arms flat on the pad.',
    'Curl slowly, stop just before the forearms are vertical and squeeze. Lower all the way under control.',
    'Don’t rest with the arms vertical at the top. Avoid loads that make your shoulders slump.'] },
  'd2-bss': { target: 'Front-leg quads · Glutes', spine: 'Brace your core and keep your torso tall', joint: 'Bend through the front knee and drop straight down', steps: [
    'Put your rear foot on the bench, reach the front foot out and plant it, then pick up the dumbbells.',
    'Keep your torso tall and lower mainly through the front leg, then drive up through the front foot.',
    'Keep most of the effort in the front leg. Switch sides after your reps.'] },
  'd2-hyperext': { target: 'Hamstrings · Glutes (spinal erectors stabilize the torso)', spine: 'Neutral spine; hinge only at the hips', joint: 'Set the pad at your hip crease', steps: [
    'Set the pad at your hip crease and hug a plate to your chest.',
    'Push your hips back as you hinge down, then rise with your hamstrings and glutes.',
    'Don’t overarch at the top — stop when your body forms a straight line.'] },
  'd2-leg-ext': { target: 'Quadriceps', spine: 'Back flat on the seat, hands on the handles', joint: 'Start at 90° and extend fully', steps: [
    'Sit with your back on the pad and knees at 90°. The pad sits in front of your lower shins.',
    'Straighten your legs fully with your quads, squeeze for a second, then lower slowly.',
    'Hold the side handles so your body doesn’t lift or shift.'] },
  'd2-calf': { target: 'Calves', spine: 'Retract your shoulder blades; bar on the rear delts, not the neck', joint: 'Let the ankles fold at the bottom, rise fully onto the toes', steps: [
    'Put the balls of your feet on the edge of a low step, set the bar on your rear shoulders and unrack it.',
    'Lower your heels slowly into a stretch and pause, then push through the forefoot as high as you can.',
    'Move slowly without bouncing. Re-rack the bar before stepping down.'] },
  'd2-rev-crunch': { target: 'Lower abs', spine: 'Curl your hips and lower back off the bench with your abs', joint: 'Knees bent, legs raised about 90° to your torso', steps: [
    'Lie face up and hold the handle behind your head. Bend your knees and raise your legs to 90°.',
    'Contract your abs to curl your hips and lower back up, bringing your knees toward your chest.',
    'Lower slowly until your lower back just touches the bench, keeping tension in your abs.'] },
  'd3-lying-raise': { target: 'Side delts', spine: 'Keep your back on the floor or pad throughout', joint: 'Hold a slight, fixed bend in your elbow', steps: [
    'Lie on your back holding the low cable handle from the opposite side.',
    'Keep the elbow angle fixed as you raise your arm out to the side, then return slowly.',
    'Don’t let your back lift or shoulders shrug. This variation keeps the traps out of it.'] },
  'd3-row': { target: 'Lats · Upper back', spine: 'Chest on the pad, spine neutral', joint: 'Start with arms long, then pull with elbows close to your sides', steps: [
    'Set the seat so you reach the handles with straight arms, and press your chest into the pad.',
    'Pull the handles horizontally toward you and squeeze your shoulder blades. Pause, then return slowly.',
    'Don’t let your chest leave the pad or use your torso for momentum.'] },
  'd3-incline': { target: 'Upper chest · Front delts · Triceps', spine: 'Ribs down, lower back on the bench', joint: 'At the bottom, stack your wrists right above your elbows', steps: [
    'Set the bench to 30–45° and press your feet into the floor. Draw your ribs down to brace.',
    'Lower the dumbbells slowly to the outside of your chest, pause, then press up over your shoulders.',
    'Don’t arch hard or let your shoulder blades lift off the bench.'] },
  'd3-incline-curl': { target: 'Biceps (long head)', spine: 'Back against the bench, neck relaxed', joint: 'Bend at the elbow without swinging it forward', steps: [
    'Set the incline so your arms hang straight down to the floor when you lean back.',
    'Turn your palms up as you curl, then lower slowly all the way.',
    'Don’t start the curl by moving your elbows forward. A small lift at the very top is fine.'] },
  'd3-lying-tri': { target: 'Triceps', spine: 'Shoulder blades and glutes on the bench, feet planted', joint: 'Keep your elbow fixed, slightly behind your head', steps: [
    'Lie on the bench with your feet planted and wrap your thumb around the dumbbell.',
    'Keep the upper arm still and bend only at the elbow to lower beside your head, then extend fully and squeeze.',
    'Keep your shoulder blades and glutes down. Get a spot if your elbow starts to wobble.'] },
  'd4-pendulum': { target: 'Quads · Glutes (assist: hamstrings, calves)', spine: 'Back and shoulders on the pad, head up', joint: 'Lower until the knee angle is just under 90°', steps: [
    'Put your back and shoulders on the pads, feet shoulder-width, toes slightly out. Release the safeties.',
    'Inhale as you lower slowly; exhale and drive through your heels to rise.',
    'Keep your back on the pad and don’t lock your knees at the top.'] },
  'd4-leg-curl': { target: 'Hamstrings', spine: 'Sit back against the seat and look forward', joint: 'Line your knees up with the machine pivot', steps: [
    'Set the lower pad just above your ankles and the upper pad snug on your thighs.',
    'Curl your legs down and squeeze the backs of your thighs, then return slowly to straighten.',
    'Start light and use the full range without bouncing.'] },
  'd4-pulldown': { target: 'Lats (assisted by the triceps long head)', spine: 'Neutral spine with a slight hip hinge', joint: 'Keep a fixed, slight bend in your elbows', steps: [
    'Stand a few steps from the cable, hinge slightly, and hold the bar with a soft elbow bend.',
    'Keep the elbow angle as you sweep the bar down to lightly touch your hips. Control the stretch on the way up.',
    'Don’t bend your elbows to pull or use torso momentum.'] },
  'd4-hammer': { target: 'Biceps · Forearms', spine: 'Core tight, shoulders back', joint: 'Keep elbows at your sides and upper arms still', steps: [
    'Stand shoulder-width with dumbbells at your sides, palms facing each other.',
    'Keep your upper arms still and curl to shoulder height without turning your palms.',
    'Don’t swing; lower slowly.'] },
  'd4-rope': { target: 'Triceps', spine: 'Abs tight, chest up, shoulders back', joint: 'Keep your elbows pinned to your sides throughout', steps: [
    'Stand a step or two from the cable, hold the rope, elbows tucked at your sides.',
    'Press the rope down and apart, squeeze your triceps at the bottom, then return.',
    'Don’t roll your shoulders forward or let the elbows drift up. Go lighter if you need momentum.'] },
  'd4-cable-crunch': { target: 'Abs', spine: 'Round your torso with your abs, not your hips', joint: 'Keep your hips in place', steps: [
    'Kneel under a high pulley and hold the rope with your hands beside your face.',
    'Keep your hips still and exhale as you curl, bringing your elbows toward your thighs.',
    'Don’t sit back into a hip hinge. Return slowly.'] },
}
