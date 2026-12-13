import {validateSharedInboxResource,type SharedInboxResource} from '../knowledge/sharedInboxResources';
import {createHash} from 'node:crypto';
import {GoogleMetadataAccessTokenProvider,type ConnectRuntimeAccessTokenProvider} from './firestoreThreadStore';
import {knowledgeText,inboxKnowledgeQuestionKey,safeAutomaticKnowledge,exactAutomaticKnowledge,type InboxKnowledgeEntry} from '../knowledge/inboxKnowledge';
type Scope={organizationId:string;product:string};
const segment=(x:string)=>{if(!x||x.length>180||x==='.'||x==='..'||/[\/\\]/.test(x))throw Error('KNOWLEDGE_SCOPE_INVALID');return encodeURIComponent(x);};
const str=(x:string)=>({stringValue:x});
const read=(d:any,k:string)=>typeof d?.fields?.[k]?.stringValue==='string'?d.fields[k].stringValue:'';
export class FirestoreInboxKnowledgeStore {
  private base:string;private fetcher:typeof fetch;private token:ConnectRuntimeAccessTokenProvider;
  constructor(options:{projectId:string;fetchImpl?:typeof fetch;tokenProvider?:ConnectRuntimeAccessTokenProvider}){
    if(!/^[a-z0-9][a-z0-9-]{4,62}[a-z0-9]$/.test(options.projectId))throw Error('KNOWLEDGE_PROJECT_INVALID');
    this.base='https://firestore.googleapis.com/v1/projects/'+options.projectId+'/databases/(default)/documents';
    this.fetcher=options.fetchImpl??globalThis.fetch.bind(globalThis);
    this.token=options.tokenProvider??new GoogleMetadataAccessTokenProvider({fetchImpl:this.fetcher});
  }
  private parent(scope:Scope){return 'connectSensitiveOrganizations/'+segment(scope.organizationId)+'/inboxKnowledge/'+segment(scope.product);}
  private async req(path:string,init:RequestInit={}){
    return this.fetcher(this.base+'/'+path,{...init,cache:'no-store',headers:{Authorization:'Bearer '+await this.token.getAccessToken(),Accept:'application/json','Content-Type':'application/json'}});
  }
  private entry(d:any,scope:Scope):InboxKnowledgeEntry|null{
    if(read(d,'organizationId')!==scope.organizationId||read(d,'product')!==scope.product||read(d,'status')!=='approved')return null;
    const id=read(d,'id'),question=knowledgeText(read(d,'question'),500),answer=knowledgeText(read(d,'answer'),2000),createdAt=read(d,'createdAt'),validUntil=read(d,'validUntil');
    return /^[a-f0-9]{64}$/.test(id)&&question&&answer&&Date.parse(validUntil)>Date.now()?{id,question,answer,createdAt,validUntil,...(d.fields?.autoReply?.booleanValue===true?{autoReply:true}:{})}:null;
  }
  async list(scope:Scope):Promise<InboxKnowledgeEntry[]>{
    const r=await this.req(this.parent(scope)+':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'approvedKnowledge'}],orderBy:[{field:{fieldPath:'createdAt'},direction:'DESCENDING'}],limit:100}})});
    if(!r.ok)throw Error('KNOWLEDGE_READ_UNAVAILABLE');
    const rows=await r.json();if(!Array.isArray(rows))throw Error('KNOWLEDGE_READ_UNAVAILABLE');
    return rows.map(x=>this.entry(x.document,scope)).filter((x):x is InboxKnowledgeEntry=>Boolean(x));
  }
  async findAutomatic(scope:Scope,question:string):Promise<InboxKnowledgeEntry|null>{
    if(!safeAutomaticKnowledge(question,'Resposta pública de referência.'))return null;
    const r=await this.req(this.parent(scope)+':runQuery',{method:'POST',signal:AbortSignal.timeout(2500),body:JSON.stringify({structuredQuery:{from:[{collectionId:'approvedKnowledge'}],where:{fieldFilter:{field:{fieldPath:'questionKey'},op:'EQUAL',value:str(inboxKnowledgeQuestionKey(question))}},limit:20}})});
    if(!r.ok)throw Error('KNOWLEDGE_READ_UNAVAILABLE');
    const rows=await r.json();if(!Array.isArray(rows)||rows.length>=20)return null;
    return exactAutomaticKnowledge(rows.map(x=>this.entry(x.document,scope)).filter((x):x is InboxKnowledgeEntry=>Boolean(x)),question);
  }
  async approve(scope:Scope,input:{question:string;answer:string;actorUid:string;autoReply?:boolean}){
    const question=knowledgeText(input.question,500),answer=knowledgeText(input.answer,2000);
    if(!question||!answer||input.autoReply===true&&!safeAutomaticKnowledge(question,answer))throw Error('KNOWLEDGE_TEXT_INVALID');
    const id=createHash('sha256').update(JSON.stringify([scope.organizationId,scope.product,question,answer])).digest('hex');
    const createdAt=new Date().toISOString(),validUntil=new Date(Date.now()+90*86400000).toISOString();
    const entry={id,question,answer,createdAt,validUntil,...(input.autoReply===true?{autoReply:true}:{})};
    const path=this.parent(scope)+'/approvedKnowledge/'+id;
    const r=await this.req(path+'?currentDocument.exists=false',{method:'PATCH',body:JSON.stringify({fields:Object.fromEntries(Object.entries({...entry,...scope,status:'approved',actorUid:input.actorUid,questionKey:inboxKnowledgeQuestionKey(question)}).map(([k,v])=>[k,typeof v==='boolean'?{booleanValue:v}:str(v)]))})});
    if(r.ok)return entry;
    if(r.status===409||r.status===412){const existing=await this.req(path);if(existing.ok){const parsed=this.entry(await existing.json(),scope);if(parsed&&parsed.question===question&&parsed.answer===answer&&Boolean(parsed.autoReply)===Boolean(input.autoReply))return parsed;}}
    throw Error('KNOWLEDGE_WRITE_UNAVAILABLE');
  }
  async listResources(scope:Scope):Promise<SharedInboxResource[]>{
    const r=await this.req(this.parent(scope)+':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'sharedResources'}],orderBy:[{field:{fieldPath:'createdAt'},direction:'DESCENDING'}],limit:100}})});
    if(!r.ok)throw Error('RESOURCE_READ_UNAVAILABLE');
    const rows=await r.json();if(!Array.isArray(rows))throw Error('RESOURCE_READ_UNAVAILABLE');
    return rows.flatMap(row=>{const d=row.document,id=read(d,'id'),createdAt=read(d,'createdAt'),resource=validateSharedInboxResource(read(d,'kind'),read(d,'label'),read(d,'value'));return resource&&read(d,'organizationId')===scope.organizationId&&read(d,'product')===scope.product&&/^[a-f0-9]{64}$/.test(id)?[{id,createdAt,...resource}]:[];});
  }
  async addResource(scope:Scope,input:{kind:'macro'|'link';label:string;value:string;actorUid:string}):Promise<SharedInboxResource>{
    const resource=validateSharedInboxResource(input.kind,input.label,input.value);if(!resource)throw Error('RESOURCE_INVALID');
    const id=createHash('sha256').update(JSON.stringify([scope.organizationId,scope.product,resource.kind,resource.label,resource.value])).digest('hex');
    const entry={...resource,id,createdAt:new Date().toISOString()};
    const path=this.parent(scope)+'/sharedResources/'+id;
    const r=await this.req(path+'?currentDocument.exists=false',{method:'PATCH',body:JSON.stringify({fields:Object.fromEntries(Object.entries({...entry,...scope,actorUid:input.actorUid}).map(([k,v])=>[k,str(v)]))})});
    if(r.ok)return entry;
    if(r.status===409||r.status===412){const old=await this.req(path);if(old.ok){const data=await old.json();if(read(data,'organizationId')===scope.organizationId&&read(data,'product')===scope.product&&read(data,'id')===id&&read(data,'label')===entry.label&&read(data,'value')===entry.value&&read(data,'kind')===entry.kind)return {...entry,createdAt:read(data,'createdAt')};}}
    throw Error('RESOURCE_WRITE_UNAVAILABLE');
  }
  async removeResource(scope:Scope,id:string){
    if(!/^[a-f0-9]{64}$/.test(id))throw Error('RESOURCE_INVALID');
    const r=await this.req(this.parent(scope)+'/sharedResources/'+id+'?currentDocument.exists=true',{method:'DELETE'});
    if(!r.ok&&r.status!==404)throw Error('RESOURCE_WRITE_UNAVAILABLE');
  }
  async revoke(scope:Scope,id:string){
    if(!/^[a-f0-9]{64}$/.test(id))throw Error('KNOWLEDGE_SCOPE_INVALID');
    const r=await this.req(this.parent(scope)+'/approvedKnowledge/'+id+'?updateMask.fieldPaths=status&updateMask.fieldPaths=question&updateMask.fieldPaths=answer&updateMask.fieldPaths=questionKey&updateMask.fieldPaths=autoReply&currentDocument.exists=true',{method:'PATCH',body:JSON.stringify({fields:{status:str('revoked'),question:str(''),answer:str(''),questionKey:str(''),autoReply:{booleanValue:false}}})});
    if(!r.ok)throw Error('KNOWLEDGE_WRITE_UNAVAILABLE');
  }
}
