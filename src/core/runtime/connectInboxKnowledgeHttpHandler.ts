import type express from 'express';
import type {CanonicalContextProvider} from './connectCore';
import {evaluateConnectInboxAuthority,canAccessInboxQueue} from '../inbox/inboxAuthority';
import type {ConnectThreadStore} from '../inbox/threadStore';
import type {ConnectMessageContentStore} from '../inbox/messageContentStore';
import type {FirestoreInboxKnowledgeStore} from '../inbox/firestoreInboxKnowledgeStore';
import {SUPPORT_PRODUCTS} from '../routing/supportIntake';
import {knowledgeText,safeAutomaticKnowledge} from '../knowledge/inboxKnowledge';
const id=(x:unknown,max=180)=>typeof x==='string'&&x.trim()&&x.length<=max&&!/[\/\\]/.test(x)?x.trim():'';
export function createInboxKnowledgeHandler(options:{contextProvider:CanonicalContextProvider;threadStore:ConnectThreadStore;messageStore:ConnectMessageContentStore;store:Pick<FirestoreInboxKnowledgeStore,'list'|'approve'|'revoke'>}){
  return async(req:express.Request,res:express.Response)=>{
    res.setHeader('Cache-Control','no-store');
    const bearer=req.headers.authorization;
    if(typeof bearer!=='string'||!/^Bearer\s+\S+$/.test(bearer))return res.status(401).json({success:false,code:'AUTH_REQUIRED'});
    const write=req.method==='POST',organizationId=id(write?req.body?.organizationId:req.query.organizationId),conversationId=id(req.params.conversationId);
    if(!organizationId||!conversationId)return res.status(400).json({success:false,code:'KNOWLEDGE_SCOPE_INVALID'});
    try{
      const resolution=await options.contextProvider.resolve({authToken:bearer,requestedOrganizationId:organizationId});
      if(resolution.status!=='resolved')return res.status(resolution.status==='identity_required'?401:403).json({success:false,code:'KNOWLEDGE_ACCESS_DENIED'});
      if(resolution.context.organizationId!==organizationId||!evaluateConnectInboxAuthority(resolution.context,'manage').allowed)return res.status(403).json({success:false,code:'KNOWLEDGE_ACCESS_DENIED'});
      const thread=await options.threadStore.load({organizationId,conversationId});
      if(!thread||thread.organizationId!==organizationId||!canAccessInboxQueue(resolution.context,thread))return res.status(404).json({success:false,code:'THREAD_NOT_FOUND'});
      const product=thread.supportContext?.product;
      if(!thread||thread.organizationId!==organizationId||thread.conversationId!==conversationId||!product||!Object.hasOwn(SUPPORT_PRODUCTS,product))return res.status(409).json({success:false,code:'KNOWLEDGE_PRODUCT_REQUIRED'});
      const scope={organizationId,product};
      if(!write)return res.json({success:true,entries:await options.store.list(scope)});
      if(req.body?.action==='revoke'){
        if(Object.keys(req.body).some(k=>!['organizationId','action','id'].includes(k))||!id(req.body.id))return res.status(400).json({success:false,code:'KNOWLEDGE_REQUEST_INVALID'});
        await options.store.revoke(scope,req.body.id);return res.json({success:true});
      }
      const question=knowledgeText(req.body?.question,500),answer=knowledgeText(req.body?.answer,2000),messageId=id(req.body?.messageId,300);
      const autoReply=req.body?.autoReply===true;
      if((req.body?.autoReply!==undefined&&typeof req.body.autoReply!=='boolean')||(autoReply&&(!['lumevia','musicscale'].includes(product)||!safeAutomaticKnowledge(question,answer))))return res.status(400).json({success:false,code:'KNOWLEDGE_AUTOMATIC_NOT_ALLOWED'});
      if(req.body?.action!=='approve'||req.body?.reviewed!==true||!question||!answer||!messageId||Object.keys(req.body).some(k=>!['organizationId','action','reviewed','question','answer','messageId','autoReply'].includes(k)))return res.status(400).json({success:false,code:'KNOWLEDGE_REQUEST_INVALID'});
      const source=await options.messageStore.get({organizationId,conversationId,messageId});
      if(!source||source.messageType!=='text'||source.organizationId!==organizationId||source.conversationId!==conversationId||source.direction!=='outbound'||!source.body||!['sent','delivered','read'].includes(source.deliveryStatus))return res.status(400).json({success:false,code:'KNOWLEDGE_SOURCE_INVALID'});
      return res.status(201).json({success:true,entry:await options.store.approve(scope,{question,answer,actorUid:resolution.context.actorUid,...(autoReply?{autoReply:true}:{})})});
    }catch{return res.status(503).json({success:false,code:'KNOWLEDGE_UNAVAILABLE'});}
  };
}
