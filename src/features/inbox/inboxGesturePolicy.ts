/** Gesture threshold shared by touch, pen and mouse. Movement cancels long press. */
export const INBOX_LONG_PRESS_MS=500;
export function movedBeyondInboxPress(x:number,y:number,startX:number,startY:number){
  return Math.hypot(x-startX,y-startY)>10;
}
