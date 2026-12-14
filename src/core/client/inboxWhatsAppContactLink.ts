/** Use only the already-authorized contact phone from the Inbox read model.
 * A deliberate click opens WhatsApp. No lookup, prefetch, message or profile scraping.
 */
export function inboxWhatsAppContactLink(phone:unknown):string|null {
  if(typeof phone!=='string'||!/^\+?[\d ()-]+$/.test(phone.trim()))return null;
  const number=phone.replace(/\D/g,'');
  return /^[1-9]\d{7,14}$/.test(number)?'https://wa.me/'+number:null;
}
