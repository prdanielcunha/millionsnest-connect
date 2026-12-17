import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import type { LanguageCode } from '../../types';
import { ConnectPushClient, pushNeedsHomeScreen, pushSupported, pushDeviceActions, type PushDeviceStatus } from '../../core/client/connectPushClient';

const copy = {
  'pt-BR': { title: 'Avisos no celular', enable: 'Ativar neste dispositivo', disable: 'Desativar neste dispositivo', devices: 'Dispositivos', revoke: 'Remover', start: 'Silenciar a partir de', end: 'Voltar a avisar às', hint: 'O aviso oculta o conteúdo. Silêncio e Não Perturbe do aparelho podem impedir alertas.', install: 'No iPhone/iPad, adicione o Connect à Tela de Início pelo Safari e abra o aplicativo instalado.', unsupported: 'Este navegador não permite notificações em segundo plano.', denied: 'Permissão negada. Revise as notificações nas configurações do aparelho.', failure: 'Não foi possível atualizar os avisos. Sua Inbox continua funcionando.', success: 'Dispositivo registrado. Envie um teste para conferir o recebimento.' },
  'en-US': { title: 'Mobile alerts', enable: 'Enable on this device', disable: 'Disable on this device', devices: 'Devices', revoke: 'Remove', start: 'Quiet from', end: 'Resume at', hint: 'Alerts hide message content. Device silence and Do Not Disturb may block alerts.', install: 'On iPhone/iPad, add Connect to your Home Screen in Safari and open the installed app.', unsupported: 'This browser does not support background notifications.', denied: 'Permission denied. Review notifications in device settings.', failure: 'Could not update alerts. Your Inbox still works.', success: 'Device enabled. Delivery depends on connectivity and device settings.' },
  'es-ES': { title: 'Avisos en el celular', enable: 'Activar en este dispositivo', disable: 'Desactivar en este dispositivo', devices: 'Dispositivos', revoke: 'Eliminar', start: 'Silenciar desde', end: 'Volver a avisar a las', hint: 'El aviso oculta el contenido. Silencio y No molestar pueden impedir avisos.', install: 'En iPhone/iPad, agrega Connect a la pantalla de inicio desde Safari y abre la aplicación instalada.', unsupported: 'Este navegador no permite notificaciones en segundo plano.', denied: 'Permiso denegado. Revisa las notificaciones en la configuración del dispositivo.', failure: 'No se pudieron actualizar los avisos. Tu Inbox sigue funcionando.', success: 'Dispositivo activado. La entrega depende de la conexión y del dispositivo.' },
};
export function InboxPushControls({ session, language, expanded = false }: { session: LiveConnectSession; language: LanguageCode; expanded?: boolean }) {
  const client = useMemo(() => new ConnectPushClient(session), [session]);
  const t = copy[language];
  const [status, setStatus] = useState<PushDeviceStatus | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [needsRepair, setNeedsRepair] = useState(false);
  const [statusError, setStatusError] = useState('');
  const epoch = useRef(0);
  const refreshEpoch=useRef(0);
  const actionPending=useRef(false);
  const [checking,setChecking]=useState(false);
  const [devicePermission,setDevicePermission]=useState<NotificationPermission|'unsupported'>('unsupported');
  const [start, setStart] = useState(0), [end, setEnd] = useState(0);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const diagnostic = {
    'pt-BR': { mode: 'Apenas avisos de teste estão disponíveis.', send: 'Testar neste celular', sent: 'O serviço aceitou o teste. Confira se o aviso apareceu neste celular.', limit: 'Aguarde um minuto antes de testar de novo.', active: 'Ativo neste dispositivo', inactive: 'Inativo neste dispositivo', noQuiet: 'Sem horário silencioso', clearQuiet: 'Remover horário silencioso', save: 'Salvar horário', expired: 'O cadastro deste celular expirou. Toque em Reativar e teste de novo.', repair: 'Reativar neste dispositivo', denied: 'Sua conta precisa estar ativa como atendente nesta organização para receber avisos de mensagens.', unavailable: 'O serviço de avisos está indisponível.', provider: 'O serviço do aparelho não confirmou o teste. Tente novamente em um minuto.' },
    'en-US': { mode: 'Only test notifications are available.', send: 'Test on this device', sent: 'The notification service accepted the test. Check this device for the alert.', limit: 'Wait a minute before testing again.', active: 'Active on this device', inactive: 'Inactive on this device', noQuiet: 'No quiet hours', clearQuiet: 'Remove quiet hours', save: 'Save quiet hours', expired: 'This device registration expired. Reactivate it and try again.', repair: 'Reactivate on this device', denied: 'Your account must be an active support operator in this organization to receive message alerts.', unavailable: 'The notification service is unavailable.', provider: 'The device service did not confirm the test. Try again in one minute.' },
    'es-ES': { mode: 'Solo están disponibles los avisos de prueba.', send: 'Probar en este dispositivo', sent: 'El servicio aceptó la prueba. Comprueba si apareció el aviso en este dispositivo.', limit: 'Espera un minuto antes de repetir la prueba.', active: 'Activo en este dispositivo', inactive: 'Inactivo en este dispositivo', noQuiet: 'Sin horario de silencio', clearQuiet: 'Quitar horario de silencio', save: 'Guardar horario', expired: 'El registro de este dispositivo caducó. Reactívalo y vuelve a probar.', repair: 'Reactivar en este dispositivo', denied: 'Tu cuenta debe estar activa como agente en esta organización para recibir avisos de mensajes.', unavailable: 'El servicio de avisos no está disponible.', provider: 'El servicio del dispositivo no confirmó la prueba. Inténtalo en un minuto.' },
  }[language];

  const refreshDevice=useCallback(async()=>{
    if(actionPending.current)return;
    const generation=epoch.current,request=++refreshEpoch.current;
    const current=()=>epoch.current===generation&&refreshEpoch.current===request;
    setChecking(true);setStatusError('');
    try{
      const [initial,inspection]=await Promise.all([client.status(),client.inspectDevice()]);
      if(!current())return;
      setStatus(initial);setDeviceId(inspection.id);setDevicePermission(inspection.permission);
      const local=initial.devices.find(d=>d.id===inspection.id&&d.enabled);
      setStart(local?.quietStart??0);setEnd(local?.quietEnd??0);
      let repair=inspection.hasSubscription&&!local;
      if(local&&inspection.permission==='granted'){
        try{
          if(await client.renew(local)){
            const renewed=await client.status();
            if(!current())return;
            setStatus(renewed);
            repair=!renewed.devices.some(d=>d.id===inspection.id&&d.enabled);
          }
        }catch(error){
          if(!current())return;
          repair=true;
          setStatusError(error instanceof Error?error.message:'PUSH_REQUEST_FAILED');
        }
      }
      if(current())setNeedsRepair(repair);
    }catch(error){
      if(current()){
        setStatus(null);setDeviceId(null);setNeedsRepair(false);
        setStatusError(error instanceof Error?error.message:'PUSH_REQUEST_FAILED');
      }
    }finally{if(current())setChecking(false);}
  },[client]);

  useEffect(()=>{
    ++epoch.current;actionPending.current=false;
    setStatus(null);setDeviceId(null);setNeedsRepair(false);setNotice('');setBusy(false);
    void refreshDevice();
    const onVisible=()=>{if(document.visibilityState==='visible')void refreshDevice();};
    document.addEventListener('visibilitychange',onVisible);
    return()=>{epoch.current++;refreshEpoch.current++;document.removeEventListener('visibilitychange',onVisible);};
  },[refreshDevice]);

  const install = pushNeedsHomeScreen();
  const supported = pushSupported();
  const local = status?.devices.find(device => device.id === deviceId && device.enabled);
  const scheduleChanged = local && (start !== local.quietStart || end !== local.quietEnd);
  const permissionDenied = supported && (devicePermission==='denied'||Notification.permission==='denied');
  const actions=pushDeviceActions({registered:!!local,needsRepair,permission:permissionDenied?'denied':devicePermission,operatorEligible:status?.operatorEligible!==false,scheduleChanged:!!scheduleChanged,busy:busy||checking});
  const active=actions.active&&!checking;
  const refreshLabel=language==='pt-BR'?'Verificar dispositivo':language==='es-ES'?'Verificar dispositivo':'Check device';
  const run = async (action: () => Promise<void>, successNotice: string, refresh = false) => {
    if(actionPending.current||checking)return;
    const generation = epoch.current;
    actionPending.current=true;refreshEpoch.current++;
    setBusy(true);
    setNotice('');
    try {
      await action();
      if (refresh && epoch.current === generation) {
        const [next, inspection] = await Promise.all([client.status(), client.inspectDevice()]);
        if (epoch.current === generation) {
          setStatus(next);
          setDeviceId(inspection.id);
          setDevicePermission(inspection.permission);
          setNeedsRepair(inspection.hasSubscription&&!next.devices.some(d=>d.id===inspection.id&&d.enabled));
        }
      }
      if (epoch.current === generation) setNotice(successNotice);
    } catch (error) {
      if (epoch.current !== generation) return;
      const code = error instanceof Error ? error.message : '';
      const expired = ['PUSH_TEST_SUBSCRIPTION_EXPIRED', 'PUSH_TEST_DEVICE_INACTIVE', 'PUSH_DEVICE_RENEWAL_CONFLICT'].includes(code);
      if (expired) setNeedsRepair(true);
      setNotice(expired ? diagnostic.expired : code === 'PUSH_PERMISSION_DENIED' ? t.denied
        : code === 'PUSH_TEST_RATE_LIMIT' ? diagnostic.limit : code === 'PUSH_TEST_DELIVERY_UNCERTAIN' ? diagnostic.provider
          : code === 'PUSH_ACCESS_DENIED' ? diagnostic.denied : code==='PUSH_WORKER_NOT_READY' ? diagnostic.unavailable : t.failure);
    } finally {
      if (epoch.current === generation) {actionPending.current=false;setBusy(false);}
    }
  };

  return <details open={expanded || undefined} className="connect-surface rounded-xl border border-[#373346] p-3 text-xs text-[#C9C5D8]">
    <summary className="connect-focus cursor-pointer font-semibold">{t.title}</summary>
    <p className="mt-3 leading-5 text-[#B4B2C4]">{install ? t.install : !supported ? t.unsupported : permissionDenied ? t.denied : t.hint}</p>
    <button type="button" disabled={busy||checking} onClick={()=>void refreshDevice()} className="connect-focus mt-2 min-h-10 rounded-lg border border-[#51456A] px-3 disabled:opacity-50">{refreshLabel}</button>
    {statusError && <p className="mt-2 text-[#F1C77A]" role="status">{statusError === 'PUSH_ACCESS_DENIED' ? diagnostic.denied : diagnostic.unavailable}</p>}
    {status?.operatorEligible === false && <p className="mt-2 text-[#F1C77A]" role="status">{diagnostic.denied}</p>}
    {status?.deliveryMode === 'test' && <p className="mt-2">{diagnostic.mode}</p>}
    {status?.publicKey && supported && !install && <>
      <p className="mt-3 font-semibold">{active ? diagnostic.active : diagnostic.inactive}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!actions.canEnable} className="connect-focus min-h-10 rounded-lg bg-[#362B4B] px-3 font-semibold text-[#DCD0FF] disabled:opacity-50"
          onClick={() => void run(() => client.enable(status.publicKey, start, end, needsRepair), t.success, true)}>
          {needsRepair || local && !active ? diagnostic.repair : local ? diagnostic.save : t.enable}
        </button>
        {local && !needsRepair && <button type="button" disabled={!actions.canTest} className="connect-focus min-h-10 rounded-lg border border-[#51456A] px-3 disabled:opacity-50"
          onClick={() => void run(() => client.test(local.id, language), diagnostic.sent)}>{diagnostic.send}</button>}
        {deviceId && <button type="button" disabled={busy||checking} className="connect-focus min-h-10 rounded-lg px-3 disabled:opacity-50"
          onClick={() => void run(() => client.disableThisDevice(), '', true)}>{t.disable}</button>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {start === end ? <span>{diagnostic.noQuiet}</span> :
          <button type="button" className="connect-focus min-h-9 rounded-lg px-2 text-[#D8CCFA]" onClick={() => setEnd(start)}>{diagnostic.clearQuiet}</button>}
        <label>{t.start}<select className="ml-2 rounded bg-[#191923] p-2" value={start} onChange={e => setStart(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
        <label>{t.end}<select className="ml-2 rounded bg-[#191923] p-2" value={end} onChange={e => setEnd(Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
      </div>
    </>}
    {status?.devices.some(device => device.id !== deviceId) && <ul aria-label={t.devices} className="mt-3 space-y-2">
      {status.devices.filter(device => device.id !== deviceId).map((device, index) => <li key={device.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>{t.devices} {index + 1} · {device.timeZone} · {device.quietStart === device.quietEnd ? diagnostic.noQuiet : `${device.quietStart}:00–${device.quietEnd}:00`}</span>
        <button type="button" disabled={busy||checking} className="connect-focus min-h-10 px-3" onClick={() => void run(() => client.revoke(device.id), '', true)}>{t.revoke}</button>
      </li>)}
    </ul>}
    {notice && <p role="status" className="mt-3">{notice}</p>}
  </details>;
}
