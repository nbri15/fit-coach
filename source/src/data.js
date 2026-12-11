/* data.js: static data (muscles, gyms, exercise library, session templates, imported records) */
var GL = {};

GL.MUSCLES = ['Chest','Shoulders','Back','Biceps','Triceps','Quads','Hamstrings','Glutes','Calves','Abs'];
/* weekly set targets used for the "neglected muscle" check */
GL.TARGETS = {Chest:10,Shoulders:10,Back:10,Biceps:8,Triceps:8,Quads:10,Hamstrings:6,Glutes:0,Calves:6,Abs:6};
/* equipment whose weights mean the same thing in every gym */
GL.FREE = ['dumbbell','barbell','bodyweight'];

GL.GYMS = [
  {id:'roefield', name:'Roefield', long:'Roefield, Clitheroe'},
  {id:'padiham',  name:'Padiham',  long:'Padiham'},
  {id:'peters',   name:"Peter's gym", long:"Peter's gym"},
  {id:'home',     name:'Home',     long:'Home'}
];

var G3 = ['roefield','padiham','peters'], ALLG = ['roefield','padiham','peters','home'];
/* id, name, primary, secondary, equipment, increment kg, rep range, sets, rest s, alternatives, gyms */
function X(id,name,p,s,eq,inc,lo,hi,sets,rest,alt,gyms,note){
  return {id:id,name:name,p:p,s:s,eq:eq,inc:inc,reps:[lo,hi],sets:sets,rest:rest,alt:alt,gyms:gyms,note:note||''};
}
GL.LIB0 = [
  X('chest_press','Chest press machine','Chest',['Triceps','Shoulders'],'machine',2.5,8,12,3,90,['bench_bb','smith_bench','db_bench','incline_machine','db_incline','pushup'],G3),
  X('db_incline','Incline dumbbell press','Chest',['Shoulders','Triceps'],'dumbbell',2.5,8,12,3,90,['incline_machine','chest_press','db_bench'],G3),
  X('db_bench','Dumbbell bench press','Chest',['Triceps','Shoulders'],'dumbbell',2.5,8,12,3,90,['bench_bb','chest_press','db_incline'],G3),
  X('bench_bb','Barbell bench press','Chest',['Triceps','Shoulders'],'barbell',2.5,6,10,3,120,['chest_press','smith_bench','db_bench'],G3),
  X('smith_bench','Smith machine bench press','Chest',['Triceps','Shoulders'],'smith',2.5,8,12,3,90,['bench_bb','chest_press','db_bench'],G3,'Weight shown is plates only; the bar is extra.'),
  X('incline_machine','Incline chest press machine','Chest',['Shoulders','Triceps'],'machine',2.5,8,12,3,90,['db_incline','chest_press'],G3),
  X('pec_deck','Pec deck','Chest',['Shoulders'],'machine',2.5,10,15,3,60,['cable_fly','chest_press'],G3),
  X('cable_fly','Cable fly','Chest',['Shoulders'],'cable',2.5,10,15,3,60,['db_incline','pushup'],G3),
  X('pushup','Push-ups','Chest',['Triceps','Shoulders'],'bodyweight',0,10,25,3,60,['db_bench'],ALLG),
  X('shoulder_press','Shoulder press machine','Shoulders',['Triceps'],'machine',2.5,8,12,3,90,['db_shoulder_press','ohp_bb','db_lateral'],['roefield','peters']),
  X('ohp_bb','Barbell overhead press','Shoulders',['Triceps'],'barbell',2.5,6,10,3,120,['db_shoulder_press','shoulder_press'],G3),
  X('db_shoulder_press','Dumbbell shoulder press','Shoulders',['Triceps'],'dumbbell',2.5,8,12,3,90,['shoulder_press'],G3),
  X('db_lateral','Dumbbell lateral raise','Shoulders',[],'dumbbell',1,10,15,3,60,['cable_lateral'],G3),
  X('cable_lateral','Cable lateral raise','Shoulders',[],'cable',1,10,15,3,60,['db_lateral'],G3),
  X('rear_delt','Rear delt fly','Shoulders',['Back'],'machine',2.5,12,15,3,60,['db_lateral'],G3),
  X('lat_pulldown','Lat pulldown','Back',['Biceps'],'machine',2.5,8,12,3,90,['seated_row','cable_row'],G3),
  X('seated_row','Seated row','Back',['Biceps'],'machine',2.5,8,12,3,90,['cable_row','barbell_row','lat_pulldown'],G3),
  X('cable_row','Cable row (per handle)','Back',['Biceps'],'cable',2.5,8,12,3,90,['seated_row','lat_pulldown'],G3),
  X('barbell_row','Barbell row','Back',['Biceps','Hamstrings'],'barbell',2.5,6,10,3,120,['seated_row','cable_row'],G3),
  X('bicep_curl','Bicep curl','Biceps',[],'dumbbell',2.5,8,12,3,60,['hammer_curl'],G3),
  X('bb_curl','Barbell curl','Biceps',[],'barbell',2.5,8,12,3,60,['bicep_curl','hammer_curl'],G3),
  X('hammer_curl','Hammer curl','Biceps',[],'dumbbell',2.5,10,15,3,60,['bicep_curl'],G3),
  X('tricep_pushdown','Tricep pushdown','Triceps',[],'cable',2.5,10,15,3,60,['overhead_tri'],G3),
  X('overhead_tri','Overhead tricep extension','Triceps',[],'cable',2.5,10,15,3,60,['tricep_pushdown'],G3),
  X('leg_press','Leg press','Quads',['Glutes','Hamstrings'],'machine',5,10,15,3,120,['goblet_squat'],G3),
  X('deadlift','Deadlift','Hamstrings',['Glutes','Back'],'barbell',2.5,5,8,3,150,['db_rdl'],G3),
  X('db_rdl','Romanian deadlift (dumbbells)','Hamstrings',['Glutes','Back'],'dumbbell',2.5,8,12,3,90,['deadlift','leg_curl'],G3),
  X('leg_curl','Seated leg curl','Hamstrings',[],'machine',2.5,10,15,3,75,['db_rdl'],G3),
  X('leg_ext','Leg extension','Quads',[],'machine',2.5,10,15,3,75,['goblet_squat'],G3),
  X('walking_lunge','Walking lunges (dumbbells)','Quads',['Glutes','Hamstrings'],'dumbbell',2.5,10,12,3,90,['goblet_squat','leg_press'],G3),
  X('goblet_squat','Goblet squat','Quads',['Glutes'],'dumbbell',2.5,8,12,3,90,['leg_press'],G3),
  X('calf_raise','Calf raise (machine)','Calves',[],'machine',5,10,15,3,60,['smith_calf'],G3),
  X('smith_calf','Smith machine calf raise','Calves',[],'smith',5,10,15,3,60,['calf_raise'],G3,'Weight shown is plates only; the bar is extra.'),
  X('incline_situp','Weighted incline sit-up','Abs',[],'dumbbell',2.5,10,15,3,60,['cable_crunch','crunch'],G3),
  X('cable_crunch','Cable crunch','Abs',[],'cable',2.5,10,15,3,60,['incline_situp','crunch'],G3),
  X('crunch','Crunches','Abs',[],'bodyweight',0,15,30,3,45,['leg_raise'],ALLG),
  X('leg_raise','Lying leg raise','Abs',[],'bodyweight',0,10,20,3,45,['crunch'],ALLG)
];

GL.TYPES = {
  ua:{name:'Upper body A', short:'Upper A', lower:false, ex:['chest_press','shoulder_press','lat_pulldown','cable_lateral','tricep_pushdown','bicep_curl','cable_crunch']},
  la:{name:'Lower body A', short:'Lower A', lower:true,  ex:['leg_press','leg_curl','leg_ext','calf_raise','incline_situp']},
  ub:{name:'Upper body B', short:'Upper B', lower:false, ex:['db_incline','seated_row','db_lateral','cable_fly','hammer_curl','overhead_tri','rear_delt']},
  lb:{name:'Lower body B', short:'Lower B', lower:true,  ex:['deadlift','goblet_squat','leg_ext','leg_curl','smith_calf','cable_crunch']},
  abs:{name:'Home abs and push-ups', short:'Home abs', lower:false, ex:['crunch','leg_raise','pushup']}
};
GL.CYCLE = ['ua','la','ub','lb'];

GL.SYMPTOMS = ['Chest pain or tightness','Dizziness or feeling faint','Unusual shortness of breath','Sharp or sudden joint pain','Heart racing or palpitations','Numbness or tingling','Other pain that is getting worse'];

/* Imported reference records from the brief. ref:true marks the record the engine starts from.
   Gym is assumed to be Roefield unless the brief says Peter's. */
function R(ex,gym,w,reps,diff,ref,note){return {ex:ex,gym:gym,w:w,reps:reps,diff:diff||null,ref:!!ref,note:note||''};}
var r3=function(n){return [n,n,n]};
GL.SEEDS = [
  R('chest_press','roefield',45,[10,10,5]),
  R('chest_press','roefield',46,r3(8),null,true),
  R('shoulder_press','roefield',38,[10,10,7],null,true),
  R('shoulder_press','peters',42.5,r3(8),'moderate',true),
  R('lat_pulldown','roefield',50,r3(10),null,true),
  R('seated_row','roefield',54,[10,7]),
  R('seated_row','roefield',57.5,r3(10),null,true),
  R('cable_row','peters',60,r3(10),'hard',true,'60 kg per handle'),
  R('db_lateral','roefield',5,r3(10),null,true),
  R('cable_lateral','roefield',9,r3(12),null,true),
  R('hammer_curl','roefield',10,r3(13),null,true),
  R('bicep_curl','roefield',12.5,r3(10),'moderate',true),
  R('tricep_pushdown','peters',25,r3(10),'moderate',true),
  R('tricep_pushdown','roefield',41,r3(10),null,true),
  R('deadlift','roefield',100,[5],'easy',true),
  R('deadlift','roefield',120,[5],'moderate'),
  R('deadlift','roefield',130,[],null,false,'Previous lift (historical strength)'),
  R('leg_press','roefield',110,r3(12),'moderate'),
  R('leg_press','roefield',114,r3(15),'moderate'),
  R('leg_press','roefield',125,r3(12),'moderate',true),
  R('leg_curl','roefield',95,r3(12),'hard',true,'Recorded as moderate/hard'),
  R('leg_ext','roefield',77,r3(12),'easy'),
  R('leg_ext','roefield',80,r3(12),'moderate',true),
  R('calf_raise','roefield',100,r3(12),null,true),
  R('smith_calf','roefield',55,r3(12),'easy',true,'55 kg plus the bar'),
  R('incline_situp','roefield',7.5,r3(12),null,true)
];
