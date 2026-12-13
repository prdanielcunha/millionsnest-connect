/** Internal inbox inactivity policy, independent of Meta's rolling service window.
 * All weekday hours count in America/Sao_Paulo. Saturday and Sunday count zero,
 * and no automatic closure may occur on either day. Holidays are not excluded.
 */
export const HUMAN_IDLE_TIME_ZONE='America/Sao_Paulo';
export const HUMAN_IDLE_MS=24*60*60_000;
const dayFormat=new Intl.DateTimeFormat('en-US',{timeZone:HUMAN_IDLE_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
const weekdayFormat=new Intl.DateTimeFormat('en-US',{timeZone:HUMAN_IDLE_TIME_ZONE,weekday:'short'});
function weekend(at:number):boolean {
  const weekday=weekdayFormat.format(at);
  return weekday==='Sat'||weekday==='Sun';
}
// Find the first millisecond of the local calendar day, including historical
// timezone offset changes. 36 hours safely brackets a Sao Paulo local day.
function dayStart(at:number):number {
  const day=dayFormat.format(at);
  let low=at-36*3600_000,high=at;
  while(high-low>1){
    const middle=Math.floor((low+high)/2);
    if(dayFormat.format(middle)===day)high=middle;else low=middle;
  }
  return high;
}
/** Latest eligible human reply time, or null when auto-closure is suspended. */
export function humanIdleWeekdayCutoff(now:number):number|null {
  if(!Number.isFinite(now)||weekend(now))return null;
  let remaining=HUMAN_IDLE_MS,end=now;
  for(let days=0;days<7;days++){
    const sample=days===0?end:end-1;
    const start=dayStart(sample);
    if(!weekend(sample)){
      const available=end-start;
      if(remaining<=available)return end-remaining;
      remaining-=available;
    }
    end=start;
  }
  return null; // fail closed if calendar computation cannot establish eligibility
}
