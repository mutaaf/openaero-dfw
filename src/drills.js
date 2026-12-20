// The drills' chunk loaders (0243): one lazy chunk holds every drill's import(), so the boot
// chunk carries one import() and Vite's preload entry for this file instead of ~24 (each a
// hashed file name, which gzip cannot shrink). main.js loadDrill(mission, lib, 'name', arm)
// fetches the drill's chunk through this one, which main.js starts fetching as it starts (before boot's first
// loadScenario), so a deep-linked drill waits on no extra round trip.
export const goAround = () => import('./goAround.js');
export const shortField = () => import('./shortField.js');
export const noFlap = () => import('./noFlap.js');
export const wingLow = () => import('./wingLow.js');
export const xwTakeoff = () => import('./xwTakeoff.js');
export const softField = () => import('./softField.js');
export const softLanding = () => import('./softLanding.js');
export const shortTakeoff = () => import('./shortTakeoff.js');
export const wake = () => import('./wake.js');
export const upset = () => import('./upset.js');
export const slowFlight = () => import('./slowFlight.js');
export const emergencyDescent = () => import('./emergencyDescent.js');
export const steepTurns = () => import('./steepTurns.js');
export const aroundPoint = () => import('./aroundPoint.js');
export const rectCourse = () => import('./rectCourse.js');
export const sTurns = () => import('./sTurns.js');
export const powerOnStall = () => import('./powerOnStall.js');
export const power180 = () => import('./power180.js');
export const deadStick = () => import('./deadStick.js');
export const pattern = () => import('./pattern.js');
export const engineOut = () => import('./engineOut.js');
export const rto = () => import('./rto.js');
export const takeoffCoach = () => import('./takeoffCoach.js');
export const windshear = () => import('./windshear.js');
export const lowIfr = () => import('./lowIfr.js');
