import { GoogleMetadataAccessTokenProvider, type ConnectRuntimeAccessTokenProvider } from '../inbox/firestoreThreadStore';
import { LUMEVIA_CATALOG, LUMEVIA_REFERENCE, type LumeviaCatalog } from './lumeviaPricing';

const record = JSON.stringify({catalog:LUMEVIA_CATALOG, referenceMarkdown:LUMEVIA_REFERENCE});
const version = LUMEVIA_CATALOG.version;
// No customer data, credentials or actual company costs. Only the approved commercial reference.
// One fixed tenant document, using server credentials. Never accepts a path or content from a request.
export class FirestoreLumeviaPricingStore {
  private readonly url: string;
  private readonly token: ConnectRuntimeAccessTokenProvider;
  constructor(projectId: string, organizationId: string, private readonly fetchImpl: typeof fetch = fetch, token?: ConnectRuntimeAccessTokenProvider) {
    if (!/^[a-z0-9][a-z0-9-]{4,62}[a-z0-9]$/.test(projectId) || !organizationId || organizationId.length > 180 || organizationId.trim() !== organizationId || /[\\/\u0000-\u001f\u007f]/.test(organizationId) || ['.','..'].includes(organizationId)) throw new Error('LUMEVIA_PRICING_SCOPE_INVALID');
    this.url = 'https://firestore.googleapis.com/v1/projects/'+projectId+'/databases/(default)/documents/organizations/'+encodeURIComponent(organizationId)+'/connectLumeviaKnowledge/pricing';
    this.token = token ?? new GoogleMetadataAccessTokenProvider({fetchImpl});
  }
  private async read(headers: Record<string,string>) {
    const response = await this.fetchImpl(this.url,{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
    if(response.status===404)return null;
    if(!response.ok)throw new Error('LUMEVIA_PRICING_READ_UNAVAILABLE');
    const doc=await response.json();
    const savedVersion=doc.fields?.version?.stringValue;
    const savedRecord=doc.fields?.recordJson?.stringValue;
    if(typeof savedVersion!=='string'||!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(savedVersion)||typeof savedRecord!=='string'||savedRecord.length>50000||typeof doc.updateTime!=='string'||!Number.isFinite(Date.parse(doc.updateTime)))throw new Error('LUMEVIA_PRICING_RECORD_INVALID');
    return {version:savedVersion,record:savedRecord,updateTime:doc.updateTime as string};
  }
  private compare(a:string,b:string) {
    const [ad,ar]=a.split('.'),[bd,br]=b.split('.');
    return ad===bd?Number(ar)-Number(br):ad.localeCompare(bd);
  }
  private verified(current: Awaited<ReturnType<FirestoreLumeviaPricingStore['read']>>): LumeviaCatalog {
    if(!current||current.version!==version||current.record!==record)throw new Error('LUMEVIA_PRICING_NOT_VERIFIED');
    return JSON.parse(current.record).catalog as LumeviaCatalog;
  }
  // Boot only: CAS create/upgrade, never overwrite a newer or conflicting revision.
  async initialize(): Promise<LumeviaCatalog> {
    const headers={Authorization:'Bearer '+await this.token.getAccessToken(),'Content-Type':'application/json'};
    const current=await this.read(headers);
    if(current?.version===version)return this.verified(current);
    if(current&&this.compare(current.version,version)>0)throw new Error('LUMEVIA_PRICING_NEWER_REVISION');
    const condition=current?'currentDocument.updateTime='+encodeURIComponent(current.updateTime):'currentDocument.exists=false';
    const response=await this.fetchImpl(this.url+'?'+condition,{method:'PATCH',headers,redirect:'error',signal:AbortSignal.timeout(5000),body:JSON.stringify({fields:{version:{stringValue:version},recordJson:{stringValue:record}}})});
    if(!response.ok&&![409,412].includes(response.status))throw new Error('LUMEVIA_PRICING_WRITE_UNAVAILABLE');
    return this.verified(await this.read(headers));
  }
  // Read only on price questions. A mismatch never results in quoting stale prices.
  async readVerified(): Promise<LumeviaCatalog> {
    return this.verified(await this.read({Authorization:'Bearer '+await this.token.getAccessToken()}));
  }
}
