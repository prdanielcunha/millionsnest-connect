// Mirrors Hub connectOrganizationUsageRead.ts canonical organizational app allowlist.
// This is presentation/defense-in-depth, never a grant. Hub revalidates each request.
export const organizationUsageAppNames=Object.freeze({musicscale:'MusicScale',nestfinance:'NestFinance',nestlocal:'NestLocal',nestjourney:'NestJourney',nestlive:'NestLive'});
export function isOrganizationUsageApp(appId:string):boolean{return Object.hasOwn(organizationUsageAppNames,appId);}
