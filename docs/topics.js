const groups=[
 ['인지 · 지도','Perception','#0284c7',{SLAM:/slam|odometry|localization|place recognition|loop closure|lidar|point cloud/i,'3D':/3d|reconstruction|gaussian splat|nerf|depth estimation/i,Vision:/detection|tracking|segmentation|perception|vision/i}],
 ['조작 · 촉각','Manipulation','#7c3aed',{Grasp:/grasp|dexter|robotic hand/i,Tactile:/tactile|haptic/i,Manipulation:/manipulat|pick.and.place|insertion|robot arm/i}],
 ['이동 · 자율주행','Mobility','#059669',{Navigation:/navigation|exploration|path planning/i,Driving:/driving|autonomous vehicle|traffic|trajectory prediction/i,Aerial:/drone|uav|aerial|quadrotor/i,Locomotion:/locomotion|humanoid|legged|biped|quadruped|walking/i}],
 ['로봇 학습','Learning','#db2777',{VLA:/vision.language.action|\bvla\w*|embodied ai/i,'LLM · VLM':/language model|\b[lv]lms?\b|vision.language/i,RL:/reinforcement learning|\brl\b/i,Imitation:/imitation|demonstration|diffusion polic/i,'Sim2Real':/sim.to.real|sim2real|domain random/i,Learning:/learning|neural|transformer|diffusion|foundation model/i}],
 ['계획 · 제어','Control','#d97706',{'Multi-robot':/multi.robot|multi.agent|swarm|multi.uav/i,Planning:/planning|trajectory optimi/i,Control:/control|dynamics|stability|safety/i}],
 ['인간 · 하드웨어','Systems','#0d9488',{Medical:/surg|medical|rehab|prosthe|exoskeleton/i,HRI:/human.robot|teleoperat|social robot|\bhri\b/i,Hardware:/actuator|soft robot|mechanism|sensor|hardware/i}],
 ['기타','Other','#64748b',{}]]
const classify=p=>{
 const matches=[]
 for(const field of [p.t,p.b]) groups.forEach((g,i)=>{
  for(const [key,re] of Object.entries(g[3]))if(re.test(field)&&!matches.some(x=>x.key===key))matches.push({key,i})
 })
 p.g=matches[0]?.i??6
 p.tags=matches.map(x=>x.key)
 return p
}
if(typeof module!=='undefined')module.exports={groups,classify}
