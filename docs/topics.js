const groups=[
 ['인지 · SLAM','Perception · SLAM','#0284c7',{SLAM:/slam|odometry|localization|place recognition|loop closure|lidar|point cloud/i,'3D':/3d|reconstruction|gaussian splat|nerf|depth estimation/i,Vision:/detection|tracking|segmentation|perception|vision/i}],
 ['조작 · 촉각','Manipulation','#7c3aed',{Grasp:/grasp|dexter|robotic hand/i,Tactile:/tactile|haptic/i,Manipulation:/manipulat|pick.and.place|insertion|robot arm/i}],
 ['이동 · 자율주행','Mobility','#059669',{Navigation:/navigation|exploration|path planning/i,Driving:/driving|autonomous vehicle|traffic|trajectory prediction/i,Aerial:/drone|uav|aerial|quadrotor/i,Locomotion:/locomotion|humanoid|legged|biped|quadruped|walking/i}],
 ['로봇 학습','Learning','#db2777',{VLA:/vision.language.action|\bvla\w*|embodied ai/i,'LLM · VLM':/language model|\b[lv]lms?\b|vision.language/i,RL:/reinforcement learning|\brl\b/i,Imitation:/imitation|demonstration|diffusion polic/i,'Sim2Real':/sim.to.real|sim2real|domain random/i,Learning:/learning|neural|transformer|diffusion|foundation model/i}],
 ['계획 · 제어','Control','#d97706',{'Multi-robot':/multi.robot|multi.agent|swarm|multi.uav/i,Planning:/planning|trajectory optimi/i,Control:/control|dynamics|stability|safety/i}],
 ['인간 · 하드웨어','Systems','#0d9488',{Medical:/surg|medical|rehab|prosthe|exoskeleton/i,HRI:/human.robot|teleoperat|social robot|\bhri\b/i,Hardware:/actuator|soft robot|mechanism|sensor|hardware/i}],
 ['시뮬레이션 · 평가','Sim & evaluation','#9333ea',{}],
 ['기타','Other','#64748b',{}]]

// Additional topics can annotate any paper. Use them for the primary area
// only when the original classifier found no title or excerpt match.
const extra=[
 [0,'Ego-motion',/\bego[- ]?(?:motion|velocity|speed)|\bego[- ]vehicle (?:speed|velocity)|\bself[- ]motion estimat/i],
 [0,'Radar · Sonar',/\b(?:radars?|sonar|doppler)\b/i],
 [0,'Registration',/point (?:set|matching)|scan[- ]to[- ]scan|(?:image|scan|cloud|rigid|map|geometric|multimodal|point set) registration|geometric alignment|image matching|feature matching|loop detection|visual (?:place|relocali)|map matching|spatial mapping|robot mapping|map building|localisation/i],
 [0,'Estimation',/state estimat|\bpose (?:estimat|graph|error|recover|prediction)|inertial|kalman|factor graph|sensor fusion|attitude estimat|\b(?:gnss|imu|rtk|ekf|vio|uwb)\b|extrinsic calibration|bundle adjustment/i],
 [0,'Imaging',/reconstructing|splatting|photogrammetr|view synthesis|camera|optical flow|stereo|depth map|object recognition|image (?:restoration|reconstruction|processing)|scene graph|scene understanding|event[- ]based vision|radiance field/i],
 [1,'Arms · Tools',/gripper|robotic arms?|dual[- ]arm|bimanual|end[- ]effector|robotic picking|robotic assembl|object rearrangement|in[- ]hand|robotic fingers?|motion retargeting|handovers?|hand[- ]eye coordination/i],
 [2,'Marine',/underwater|subsea|marine robot|surface vehicle|maritime|autonomous ship|\b(?:auvs?|usvs?|rovs?)\b/i],
 [2,'Ground vehicles',/mobile robot|ground vehicle|self[- ]driving|vehicle drives|vehicle (?:motion|routing|platoon|trajectory)|autonomous (?:car|racing|truck|parking)|lane chang|car.following|autonomous mobility|delivery robot|wheeled robot|rover|off[- ]road|terrain travers/i],
 [2,'Flight',/aircraft|air vehicle|rotorcraft|multirotor|quadcopter|fixed.wing|air mobility|autonomous flight|satellite rendezvous|spacecraft|free.flying robot|orbital robot|planetary rover/i],
 [2,'Gait',/\bgait|exosuit|robot running|legged|robotic leg|robot balance|robotic mobility|running robot|limbed robot/i],
 [3,'World models',/world[- ]?(?:action[- ]?)?model|world simulato|\bwam[s]?\b|video prediction/i],
 [3,'Robot policies',/\bpolic(?:y|ies)\b|visuomotor|action (?:model|chunk|predict|token|generation|representation)|reward model|offline rl|robot skill|skill acquisition/i],
 [3,'Embodied AI',/embodied (?:autonomy|agent|intelligence|reasoning|model|task|system|question|foundation|memory)|physical ai|agentic robot|robot.use agent|multimodal (?:reasoning|model|agent)|robot foundation|robot self.evolution|robotic reasoning|household reasoning|spatiotemporal memory/i],
 [3,'Model training',/fine[- ]?tuning|pre[- ]?train|post[- ]?train|self.supervis|zero.shot|few.shot|distillation|denoising model|generative (?:model|ai)|deep network|action.conditioned|evolutionary algorithm/i],
 [4,'Decision making',/decision.making|pursuit.evasion|pursuer|behavior tree|robot plans|task inference|token routing|robot fleet|agv fleet|markov decision|game.theor|nash equilibri|task allocation|task scheduling|multi.robot coordination|cooperative transport|formation flying|distributed consensus/i],
 [4,'Motion',/trajector(?:y|ies)|collision (?:avoidance|checking|detection)|obstacle avoidance|robot motions?|motion (?:generation|synthesis|prediction)|path (?:finding|following|generation)|inverse kinematic|model predictive|barrier function|reachable set|reachability|lyapunov/i],
 [4,'Optimization',/optimi[sz]ation|optimal transport|least.squares|convex program|mixed.integer|linear programming|stochastic gradient|nonlinear programming/i],
 [5,'Robot design',/continuum robot|tendon.driven|cable.driven|compliant robot|pneumatic|origami|robot(?:ic)? design|design of (?:a |an )?(?:novel |new )?robot|bio.inspired|micro.robot|microrobot|flexible robot|kinematic|system identification|parameter identification|robot morphology|mechatronic|variable stiffness|actuation|robot joint|joint torque|gearbox|transmission design/i],
 [5,'Human factors',/robot.human|human.machine|human.guided|human pointing|human (?:interact|motion|behavior|behaviour|factor|preference|feedback|intent|pose|value|operator)|human.in.the.loop|human.centered|human.agent|collaborative robot|cobot|assistive robot|wearable|wheelchair|patient|rehabilitation|user stud(?:y|ies)|surgical|elderly|social interaction|social agents?|expressive robots?|caregiving robots?|robot privacy|human values|service robots?|nonverbal|human communication|cannulation/i],
 [5,'Robot systems',/\bros ?2?\b|middleware|real.time operating system|robot software|robotic systems? architecture|robot operating system|networked robot|semantic communication|wireless communication|edge computing|robot cybersecurity|robotic inspection|automated laborator|robotic laborator|robot deployment|robot software|robot communication|robot.to.robot|automated vehicle|predictive maintenance|fault diagnosis|industrial automation/i],
 [6,'Simulation',/\bsimulat(?:ion|or|ing|ed)s?\b|digital twin|synthetic data|hardware.in.the.loop|physics engine|virtual environment/i],
 [6,'Evaluation',/benchmark|dataset|data set\b|testbed|reproducibility|reproducible research|anomaly (?:isolation|diagnosis)|benchmarking|testing of agentic|evaluation (?:framework|protocol|metric)|systematic (?:literature )?review|survey of|failure monitor/i]
]
const primaryCount=groups.map(g=>Object.keys(g[3]).length)
for(const [i,key,re] of extra)groups[i][3][key]=re
const rules=groups.flatMap((g,i)=>Object.entries(g[3]).map(([key,re],j)=>({key,re,i,primary:j<primaryCount[i]})))
const classify=p=>{
 const matches=[],additional=[]
 for(const field of [p.t,p.b]){
  for(const rule of rules){
   const target=rule.primary?matches:additional
   if(rule.re.test(field)&&!target.includes(rule))target.push(rule)
  }
 }
 const topics=matches.concat(additional)
 // Prefer the sensing task over the learning method, without overriding
 // existing application areas such as navigation or manipulation.
 if(topics[0]?.i===3||topics[0]?.i===0){
  const direct=additional.filter(r=>['Ego-motion','Radar · Sonar'].includes(r.key)&&r.re.test(p.t))
  if(direct.length){
   for(const r of direct)topics.splice(topics.indexOf(r),1)
   topics.unshift(...direct)
  }
 }
 p.g=topics[0]?.i??groups.length-1
 p.tags=topics.map(x=>x.key)
 return p
}
if(typeof module!=='undefined')module.exports={groups,classify}
