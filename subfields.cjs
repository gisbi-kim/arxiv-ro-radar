// Ordered within each parent. Prefer direct title evidence, then the excerpt.
// The final entry is a broad fallback. Only labels are shipped to the browser.
const fields=[
 [
  ['자기운동 · 오도메트리','Ego-motion & odometry',/ego[- ]?(?:motion|velocity|speed)|ego.vehicle speed|odometr|\bvio\b|visual.inertial/i],
  ['SLAM · 지도 생성','SLAM & mapping',/slam|map building|mapping|pose graph|bundle adjustment/i],
  ['측위 · 장소 인식','Localization & places',/locali[sz]ation|place recognition|loop (?:closure|detection)|map matching|\bgnss\b/i],
  ['점군 · 정합','Point clouds & registration',/point (?:cloud|set)|lidar|scan matching|registration|correspondence/i],
  ['상태 추정 · 센서 융합','Estimation & fusion',/state estimat|fusion|kalman|inertial|factor graph|calibration|pose estimat|attitude estimat/i],
  ['레이더 · 소나','Radar & sonar',/radar|doppler|sonar/i],
  ['3D 재구성 · 깊이','3D reconstruction',/reconstruct|splat|radiance field|nerf|depth|stereo|view synthesis/i],
  ['검출 · 추적 · 분할','Detection & tracking',/detect|tracking|segmentation|object recognition|occupancy/i],
  ['시각 · 언어 인식','Vision & language',/vision.language|visual.language|visual grounding|visual reasoning/i],
  ['영상 · 장면 인식','Vision & scenes']
 ],
 [
  ['촉각 · 힘 감지','Touch & force',/tactile|haptic|touch|force sens|contact sens/i],
  ['손 · 정교한 조작','Dexterous hands',/dexter|robot(?:ic)? hand|in.hand|finger/i],
  ['파지 · 그리퍼','Grasp & grippers',/grasp|gripper|picking/i],
  ['양팔 · 협동 조작','Bimanual tasks',/bimanual|dual.arm|two.arm|handover|cooperative manipulat/i],
  ['조립 · 도구 사용','Assembly & tools',/assembl|insert|screwdriv|tool use|peg.in.hole/i],
  ['조작 정책 · 시연','Manipulation policies',/polic(?:y|ies)|imitation|demonstration|visuomotor|action model|skill learning/i],
  ['조작 일반','General manipulation']
 ],
 [
  ['수중 · 해양','Marine',/underwater|marine|maritime|surface vessel|surface vehicle|subsea|\b[au]svs?\b|\bauvs?\b/i],
  ['드론 · 항공우주','Flight & space',/aerial|aircraft|air vehicle|quadrotor|drone|uav|flight|multirotor|spacecraft|quadcopter/i],
  ['보행 · 휴머노이드','Legged robots',/legged|biped|walking|gait|humanoid|quadruped|locomotion/i],
  ['주행 예측 · 교통','Traffic prediction',/trajectory prediction|traffic|motion prediction|vehicle prediction|lane change/i],
  ['자율주행 · 차량','Driving & vehicles',/driving|vehicle|parking|autonomous car|racing|rover/i],
  ['탐사 · 경로 탐색','Exploration & paths',/exploration|path planning|frontier|traversab/i],
  ['내비게이션','Navigation']
 ],
 [
  ['월드 모델','World models',/world[- ]?(?:action[- ]?)?model|world simulator|\bwams?\b|video prediction/i],
  ['VLA · 체화 AI','VLA & embodied AI',/vision.language.action|\bvla\w*|embodied|physical ai/i],
  ['언어 · 멀티모달','Language & VLM',/language model|\b[lv]lms?\b|vision.language|multimodal/i],
  ['강화학습','Reinforcement learning',/reinforcement learning|\brl\b|reward model/i],
  ['모방 · 시연 학습','Imitation learning',/demonstration|imitation|behavio.r? clon/i],
  ['시뮬레이션 전이','Sim-to-real',/sim.to.real|sim2real|domain random|domain adapt|real.to.sim/i],
  ['생성 모델 · 정책','Generative policies',/diffusion|flow matching|visuomotor|polic(?:y|ies)|action chunk|action model/i],
  ['표현 · 모델 학습','Model learning']
 ],
 [
  ['다중 로봇 · 군집','Multi-robot',/multi.robot|multi.agent|swarm|multi.uav|formation|consensus|fleet/i],
  ['안전 · 충돌 회피','Safety & avoidance',/barrier function|safe(?:ty)?\b|collision|obstacle|reachability/i],
  ['예측 · 최적 제어','Predictive control',/optimal control|model predictive|\b[n]?mpc\b|predictive control/i],
  ['과제 계획 · 의사결정','Task planning',/task (?:planning|allocat|schedul)|decision|game theor|behavior tree|task and motion/i],
  ['동작 · 궤적 계획','Motion planning',/planning|trajectory|trajectories|path finding|motion generation/i],
  ['수치 최적화','Optimization',/optimi[sz]ation|programming|least.squares/i],
  ['동역학 · 피드백 제어','Dynamics & control']
 ],
 [
  ['의료 · 재활','Medical robotics',/surg|rehab|prosthe|exoskeleton|medical|patient|wheelchair|cannulation/i],
  ['원격조작 · 인터페이스','Teleoperation',/teleoperat|interface|telemanipulat|remote operation/i],
  ['인간 상호작용','HRI',/human|social|assistive|collaborative|user stud|\bhri\b|cobot/i],
  ['소프트 로봇','Soft robots',/soft robot|continuum|pneumatic|flexible robot|origami/i],
  ['센서 · 전자장치','Sensors & electronics',/sensor|electronic|circuit|sensing/i],
  ['시스템 · 통신','Systems & networks',/communication|middleware|network|software|\bros2?\b|edge computing/i],
  ['기구 · 구동기','Mechatronics']
 ],
 [
  ['디지털 트윈','Digital twins',/digital twin/i],
  ['데이터셋 · 벤치마크','Data & benchmarks',/dataset|data set|benchmark|synthetic data/i],
  ['시뮬레이터 · 물리','Physics simulation',/simulat|physics engine|virtual environment/i],
  ['평가 · 재현성','Evaluation']
 ],
 [
  ['리뷰 · 연구 동향','Surveys & outlook',/review|roadmap|survey|perspective|position:|future of/i],
  ['응용 · 현장 사례','Applications',/agricultur|factory|industrial|manufactur|construction|inspect|warehouse|laborator|farm|maintenance/i],
  ['수학 · 기초 이론','Theory',/theorem|algebra|geometr|manifold|topolog|lie group|mathematical|theoretic/i],
  ['미분류','Unclassified']
 ]
]
function subfield(p){
 const rules=fields[p.g]
 for(const text of [p.t,p.b]){
  const i=rules.findIndex(([, ,re])=>re&&re.test(text))
  if(i>=0)return i
 }
 return rules.length-1
}
module.exports={fields,subfield}
