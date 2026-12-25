// Messages entre les deux conducteurs pendant l'échange : « Je suis dans les bouchons »,
// « Je vous attends 5 minutes de plus »… Messages tout prêts en un appui, ou texte court, écrit ou
// dicté (à l'arrêt).
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../vendor/htm-preact.js';
import { Btn, Modal } from './components.js';
import { QUICK_MESSAGES, RULES } from '../core/rules.js';
import { clockText } from '../core/format.js';
import { FounderBadge } from './founder.js';
import { getLang } from '../services/i18n-dom.js';
import { dictationSupported, startDictation } from '../services/dictation.js';
import { holdVoice } from '../services/voice.js';

export const unreadMessages = (chat) => (chat?.messages || []).filter((m) => !m.mine && m.id > chat.seen);

/** Le texte écrit par l'autre personne n'est jamais traduit ni interprété ; les messages tout prêts le sont. */
const Body = ({ m }) => (m.quick ? html`<span>${m.text}</span>` : html`<span data-no-i18n>${m.text}</span>`);

/** Dernier message reçu et pas encore lu, en haut du panneau : un appui ouvre la conversation. */
export function MessageStrip({ ctx, r }) {
  const list = unreadMessages(r.chat);
  const last = list[list.length - 1];
  if (!last || ctx.ui.chat) return null;
  return html`<button type="button" class="msg-strip" onClick=${() => ctx.setUi({ chat: true })}>
    <span class="msg-ico" aria-hidden="true">💬</span>
    <span class="msg-text"><b data-no-i18n>${r.other.pseudo}</b><${Body} m=${last} /></span>
    <span class="msg-reply">Répondre</span>
  </button>`;
}

/** Quand la dictée ne marche pas ici, le micro du clavier marche toujours. */
const KEYBOARD = 'Touchez le champ de texte, puis le micro de votre clavier.';
const DICTATION_HELP = {
  silent: ['Je n’ai rien entendu. Réessayez en parlant près du téléphone.', KEYBOARD],
  denied: ['Le micro est bloqué. Autorisez-le dans les réglages du téléphone.', KEYBOARD],
  unavailable: ['La dictée ne répond pas sur ce téléphone.', KEYBOARD],
};

/** Écrire ou dicter. Le texte dicté arrive dans le champ : on le relit, puis on l'envoie. */
function Composer({ busy, text, setText, onSend }) {
  const [live, setLive] = useState(null); // null, ou texte entendu jusqu'ici
  const [help, setHelp] = useState(null);
  const [broken, setBroken] = useState(!dictationSupported());
  const job = useRef(null);
  const field = useRef(null);
  const close = () => {
    job.current = null;
    holdVoice(false);
    setLive(null);
  };
  // conversation fermée, ou la voiture repart : on arrête d'écouter
  useEffect(() => () => (job.current?.cancel(), holdVoice(false)), []);
  // le champ grandit avec le texte : on relit tout avant d'envoyer
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [text, live]);
  const submit = (e) => {
    e.preventDefault();
    if (text.trim() && !busy) onSend();
  };
  const talk = () => {
    setHelp(null);
    if (broken) {
      setHelp('unavailable');
      return field.current?.focus();
    }
    holdVoice(true);
    setLive('');
    job.current = startDictation({
      lang: getLang(),
      max: RULES.chat.maxLength,
      onText: setLive,
      onEnd: ({ text: said, error }) => {
        close();
        if (said) return setText(said);
        if (error === 'unavailable') setBroken(true);
        setHelp(error);
      },
    });
  };
  if (live !== null) {
    return html`<div class="chat-listen">
      <p class="listen-text" aria-live="polite"><span class="listen-dot" aria-hidden="true"></span>${live ? html`<span data-no-i18n>${live}</span>` : html`<span>Parlez, je vous écoute…</span>`}</p>
      <div class="listen-btns">
        <${Btn} kind="ghost" onClick=${() => (job.current?.cancel(), close())}>Annuler</${Btn}>
        <${Btn} kind="search" onClick=${() => job.current?.stop()}>J’ai fini</${Btn}>
      </div>
    </div>`;
  }
  return html`<form class="chat-form" onSubmit=${submit}>
      <textarea ref=${field} class="input" rows="1" value=${text} maxlength=${RULES.chat.maxLength} placeholder="Écrire un message…" aria-label="Votre message" autocomplete="off" enterkeyhint="send" onKeyDown=${(e) => e.key === 'Enter' && !e.isComposing && submit(e)} onInput=${(e) => (setHelp(null), setText(e.target.value.replace(/\n/g, ' ')))}></textarea>
      ${text.trim() || busy
        ? html`<${Btn} type="submit" kind="search" busy=${busy}>Envoyer</${Btn}>`
        : html`<${Btn} kind="search" class="talk" label="Parler : dicter un message" onClick=${talk}><span aria-hidden="true">🎤</span> Parler</${Btn}>`}
    </form>
    ${help ? html`<p class="chat-off" role="status">${DICTATION_HELP[help].map((line) => html`<span>${line} </span>`)}</p>` : null}`;
}

export function ChatSheet({ ctx, r, onClose }) {
  const { chat, role, other } = r;
  const [text, setText] = useState('');
  const [warn, setWarn] = useState(null);
  const end = useRef(null);
  const lastId = chat.messages.length ? chat.messages[chat.messages.length - 1].id : 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
    if (lastId > chat.seen) ctx.backend.call('readMessages', { id: lastId }).catch(() => {});
  }, [lastId]);
  const send = async (payload) => {
    setWarn(null);
    const res = await ctx.act('sendMessage', payload);
    if (!res.ok) return;
    if (res.result?.sent === false) return setWarn(res.result.message);
    if (payload.text) setText('');
  };
  const busy = ctx.busy === 'sendMessage';
  const rolling = role === 'seeker' && (ctx.pos?.speed || 0) > RULES.chat.freeTextMaxSpeed;
  const lastMine = [...chat.messages].reverse().find((m) => m.mine);
  return html`<${Modal} onClose=${onClose} tone="chat">
    <div class="chat">
      <div class="chat-head">
        <h2>Messages avec ${other.pseudo} <${FounderBadge} n=${other.founder} /></h2>
        <button type="button" class="chat-close" aria-label="Fermer" onClick=${onClose}>✕</button>
      </div>
      ${rolling ? html`<p class="chat-off">🚗 Vous roulez : arrêtez-vous avant de toucher à l'écran.</p>` : null}
      <div class="chat-list" role="log" aria-live="polite">
        ${chat.messages.length
          ? chat.messages.map(
              (m) => html`<div key=${m.id} class=${`bubble${m.mine ? ' mine' : ''}`}>
                <${Body} m=${m} />
                <span class="bubble-at">${clockText(m.at)}${m === lastMine && chat.otherSeen >= m.id ? html` · <b>Vu</b>` : null}</span>
              </div>`,
            )
          : html`<p class="muted small chat-empty">Un bouchon, un retard, une question ? Prévenez ${other.pseudo} d'un appui.</p>`}
        <span ref=${end}></span>
      </div>
      ${chat.closed
        ? html`<p class="chat-off">Les messages sont coupés pour cet échange.</p>`
        : html`<div class="chat-quick" role="group" aria-label="Messages tout prêts">
              ${QUICK_MESSAGES[role].map((q) => html`<button type="button" class="quick" disabled=${busy} onClick=${() => send({ quick: q.id })}>${q.text}</button>`)}
            </div>
            ${warn ? html`<p class="chat-warn" role="alert">${warn}</p>` : null}
            ${chat.textOff
              ? html`<p class="chat-off">Messages écrits coupés pour cet échange, après plusieurs messages insultants.</p>`
              : rolling
                ? null
                : html`<${Composer} busy=${busy} text=${text} setText=${setText} onSend=${() => send({ text })} />`}`}
      <div class="chat-foot">
        <span class="muted">Messages filtrés, effacés après un jour.</span>
        <button type="button" class="link-btn" onClick=${() => (onClose(), ctx.setModal({ type: 'flag', data: { resId: r.id, pseudo: other.pseudo, reason: 'message' } }))}>Signaler ${other.pseudo}</button>
      </div>
    </div>
  </${Modal}>`;
}
