const messages = {
  tr: {
    title:"Yorumlar", unavailable:"Yorumlar şu anda açık değil.", none:"Henüz yayımlanmış yorum yok.",
    privacy:"Takma adla yorum yazabilir, yanıt verebilir ve tepki bırakabilirsiniz. Yorumlar inceleme sonrasında görünür. Lütfen kişisel bilgi paylaşmayın. Rastgele bir tarayıcı kimliği tepkinizi hatırlar ve gönderim sınırlarını uygular. Aşırı gönderimi sınırlamak için ağ adresinden türetilen özetler kullanılır.",
    name:"Ad veya takma ad", message:"Yorumunuz", submit:"Yorumu gönder", wait:"Gönderiliyor…",
    pending:"Yorumunuz alındı ve moderasyon bekliyor.", reply:"Yanıtla", cancel:"Yanıtı iptal et",
    replyTo:"Yanıt verilen yorum", failed:"İşlem tamamlanamadı. Bağlantınızı kontrol edip yeniden deneyin.",
    invalid_input:"Adınızı ve yorumunuzu kontrol edin.", rate_limit:"Çok sık işlem yaptınız. Biraz sonra tekrar deneyin.",
    reserved_name:"Bu ad doğrulanmış roller için ayrılmış. Başka bir ad seçin.",
    challenge:"Güvenlik doğrulamasını tamamlayın.", challenge_unavailable:"Güvenlik doğrulaması şu anda erişilemiyor.",
    duplicate:"Bu yorum daha önce alındı.", found:"Doğrulanmış kurucu", mod:"Doğrulanmış moderatör",
    reacted:"Tepki kaydedildi.", reaction_conflict:"Tepki başka bir sekmede değişti. Güncel seçim gösteriliyor.", reaction_unavailable:"Tepki vermek için tarayıcı depolamasına izin verin.",
    like:"Beğen", applaud:"Alkışla", insightful:"İlham verici", funny:"Eğlenceli", reactions:"Yazıya tepki", options:"Tepki seçenekleri", remove:"Tepkiyi kaldır", count:"tepki", more:"Diğer yorumları göster",
  },
  en: {
    title:"Comments", unavailable:"Comments are currently unavailable.", none:"No published comments yet.",
    privacy:"You can comment, reply and react under a nickname. Comments appear after moderation. Please leave personal information out. A random browser identifier remembers your reaction and helps enforce submission limits. We use fingerprints derived from your network address to limit submissions.",
    name:"Name or nickname", message:"Your comment", submit:"Submit comment", wait:"Submitting…",
    pending:"Your comment was received and is awaiting moderation.", reply:"Reply", cancel:"Cancel reply",
    replyTo:"Replying to", failed:"This action could not be completed. Check your connection and try again.",
    invalid_input:"Check your name and comment.", rate_limit:"Too many requests. Please try again later.",
    reserved_name:"This name is reserved for verified roles. Choose another name.",
    challenge:"Complete the security check.", challenge_unavailable:"The security verification service is unavailable.",
    duplicate:"This comment was already received.", found:"Verified founder", mod:"Verified moderator",
    reacted:"Reaction saved.", reaction_conflict:"Your reaction changed in another tab. The current selection is shown.", reaction_unavailable:"Allow browser storage to add a reaction.",
    like:"Like", applaud:"Applaud", insightful:"Insightful", funny:"Funny", reactions:"Article reaction", options:"Reaction options", remove:"Remove reaction", count:"reactions", singular:"reaction", more:"Load more comments",
  },
};
const reactionIcons = {like:"👍",applaud:"👏",insightful:"💡",funny:"😄"};
const kinds = Object.keys(reactionIcons);
const readerKey = "jei-reaction-reader";
function browserReader() {
  function readOrCreate() {
    const existing = localStorage.getItem(readerKey);
    if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(existing ?? "")) return existing;
    const reader = crypto.randomUUID();
    localStorage.setItem(readerKey,reader);
    return reader;
  }
  return navigator.locks ? navigator.locks.request(readerKey,readOrCreate) : Promise.resolve().then(readOrCreate);
}

const node = (tag, value = "", cls = "") => {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (cls) element.className = cls;
  return element;
};

let turnstilePromise;
function loadTurnstile() {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile);
  if (!turnstilePromise) turnstilePromise = new Promise((resolve,reject) => {
    const element = node("script");
    element.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    element.async = true;
    element.onload = () => globalThis.turnstile?.render ? resolve(globalThis.turnstile) : reject();
    element.onerror = reject;
    document.head.append(element);
  });
  return turnstilePromise;
}

async function setup(mount) {
  const l = document.documentElement.lang.startsWith("tr") ? "tr" : "en";
  const copy = messages[l];
  const local = ["localhost","127.0.0.1"].includes(location.hostname);
  const demo = local && mount.hasAttribute("data-comments-demo");
  const configured = mount.dataset.apiOrigin;
  let api;
  try {
    const url = new URL(configured || (demo ? location.origin : ""));
    if (url.protocol === "https:" || (demo && url.origin === location.origin)) api = url.origin;
  } catch { /* An unconfigured private preview stays offline. */ }
  mount.classList.add("jei-comments");
  mount.replaceChildren();
  const heading = node("h2",copy.title);
  const status = node("p","","jei-status");
  status.setAttribute("role","status");
  mount.append(heading,status);
  if (!api) { status.textContent = copy.unavailable; return; }
  const endpoint = api + "/articles/" + encodeURIComponent(mount.dataset.journalId);
  const sitekey = mount.dataset.turnstileSiteKey;
  const writable = demo || !!sitekey;
  const reader = writable ? await browserReader().catch(() => null) : null;
  const reactionHeaders = reader ? {"X-JEI-Reader":reader} : {};
  const submissionHeaders = writable ? {"X-JEI-Reader":reader ?? crypto.randomUUID()} : {};
  async function get(cursor) {
    const url = cursor ? endpoint + "?cursor=" + encodeURIComponent(cursor) : endpoint;
    const res = await fetch(url,{credentials:"omit",headers:reactionHeaders});
    if (!res.ok) throw new Error("failed");
    return res.json();
  }
  let parentId = null;
  let challenge = "";
  let widget;
  let selectedReaction;
  let commentRequestId;
  let busy = false;
  const articleActions = node("div","","jei-reactions");
  articleActions.setAttribute("aria-label",copy.reactions);
  const thread = node("div","","jei-thread");
  const more = node("button",copy.more,"jei-more");
  more.type = "button";
  more.hidden = true;
  mount.append(articleActions,thread,more);
  let visibleThread;

  const form = node("form","","jei-form");
  const replyRow = node("div","","jei-reply-context");
  const replyText = node("span");
  const cancel = node("button",copy.cancel);
  cancel.type = "button";
  replyRow.append(replyText,cancel);
  replyRow.hidden = true;
  const nameInput = node("input");
  nameInput.name = "nickname";
  nameInput.autocomplete = "off";
  nameInput.maxLength = 48;
  nameInput.required = true;
  const memo = node("textarea");
  memo.name = "comment";
  memo.maxLength = 2500;
  memo.minLength = 2;
  memo.rows = 4;
  memo.required = true;
  const labeled = (label, field) => {
    const wrapper = node("label",label);
    wrapper.append(field);
    return wrapper;
  };
  const widgetArea = node("div","","jei-check");
  const send = node("button",copy.submit,"jei-send");
  send.type = "submit";
  form.append(replyRow,labeled(copy.name,nameInput),labeled(copy.message,memo),widgetArea,send);
  const reactionWidget = node("div","","jei-check");
  if (writable) mount.append(node("p",copy.privacy,"jei-notice"),form,reactionWidget);

  function setReply(item) {
    const nextParent = item?.id ?? null;
    if (nextParent !== parentId) commentRequestId = undefined;
    parentId = nextParent;
    replyRow.hidden = !item;
    replyText.textContent = item ? `${copy.replyTo} ${item.display_name}` : "";
    if (item) memo.focus();
  }
  cancel.addEventListener("click",() => setReply(null));
  form.addEventListener("input",() => { commentRequestId = undefined; });

  async function submit(action, payload, token) {
    const result = await fetch(endpoint + "/" + action,{
      method:"POST",credentials:"omit",headers:{"Content-Type":"application/json",...submissionHeaders},
      body:JSON.stringify({...payload,challenge:token,requestId:payload.requestId ?? crypto.randomUUID()}),
    });
    const json = await result.json();
    if (!result.ok) throw Object.assign(new Error(json.error || "failed"),{response:json});
    return json;
  }
  async function renderChallenge(target, action, callback, clearReaction) {
    const turnstile = await loadTurnstile();
    return turnstile.render(target,{
      sitekey, action, callback, size: "compact",
      "expired-callback":() => { if (action === "comments") challenge = ""; else clearReaction?.(); },
      "error-callback":() => { clearReaction?.(); status.textContent = copy.challenge_unavailable; },
    });
  }
  if (!demo && writable) {
    // Only readers who interact with the form load the external widget.
    form.addEventListener("focusin",async () => {
      try { widget = await renderChallenge(widgetArea,"comments",token => { challenge = token; }); }
      catch { status.textContent = copy.challenge_unavailable; }
    },{once:true});
  }
  form.addEventListener("submit",async event => {
    event.preventDefault();
    if (busy || selectedReaction) return;
    if (!demo && !challenge) { status.textContent = copy.challenge; return; }
    busy = true;
    send.disabled = true;
    status.textContent = copy.wait;
    try {
      commentRequestId ??= crypto.randomUUID();
      await submit("comments",{name:nameInput.value,message:memo.value,parentId,requestId:commentRequestId},demo ? "demo" : challenge);
      commentRequestId = undefined;
      memo.value = "";
      setReply(null);
      status.textContent = copy.pending;
    } catch(error) { status.textContent = copy[error.message] ?? copy.failed; }
    finally {
      challenge = "";
      if (widget !== undefined) globalThis.turnstile?.reset(widget);
      send.disabled = false;
      busy = false;
    }
  });

  let reactionId;
  let pendingRequest;
  let openPicker;
  const numberFormat = new Intl.NumberFormat(l);
  function icon(kind) {
    const symbol = node("span",reactionIcons[kind],"jei-reaction-icon");
    symbol.setAttribute("aria-hidden","true");
    return symbol;
  }
  function hidePicker() {
    if (!openPicker) return;
    openPicker.picker.hidden = true;
    openPicker.options.setAttribute("aria-expanded","false");
    openPicker = undefined;
  }
  function closeOutside(event) {
    if (openPicker && !openPicker.control.contains(event.target)) hidePicker();
  }
  document.addEventListener("pointerdown",closeOutside);
  document.addEventListener("focusin",closeOutside);

  function applyReactionState(data, target) {
    visibleThread = {...visibleThread,reactions:data.reactions,selection:data.selection};
    const focused = mount.contains(document.activeElement);
    render(visibleThread);
    if (focused) mount.querySelector(`[data-reaction-target="${target}"] .jei-reaction-main`)?.focus({preventScroll:true});
  }
  async function react(target,nextKind) {
    if (busy || selectedReaction) return;
    const current = visibleThread.selection?.[target];
    const kind = current?.kind === nextKind ? null : nextKind;
    const revision = current?.revision ?? null;
    if (pendingRequest?.target !== target || pendingRequest.kind !== kind || pendingRequest.revision !== revision) {
      pendingRequest = {target,kind,revision,requestId:crypto.randomUUID()};
    }
    selectedReaction = pendingRequest;
    const reset = () => {
      if (reactionId !== undefined) globalThis.turnstile?.remove(reactionId);
      reactionId = undefined;
      reactionWidget.replaceChildren();
      busy = false;
      selectedReaction = null;
    };
    async function complete(token) {
      busy = true;
      try {
        const state = await submit("reactions",selectedReaction,token);
        pendingRequest = undefined;
        applyReactionState(state,target);
        status.textContent = copy.reacted;
      } catch (error) {
        if (error.message === "reaction_conflict") {
          pendingRequest = undefined;
          applyReactionState(error.response,target);
        }
        status.textContent = copy[error.message] ?? copy.failed;
      } finally { reset(); }
    }
    if (demo) { await complete("demo"); return; }
    reactionWidget.scrollIntoView({block:"nearest"});
    status.textContent = copy.challenge;
    try { reactionId = await renderChallenge(reactionWidget,"reactions",complete,reset); }
    catch { reset(); status.textContent = copy.challenge_unavailable; }
  }

  function reactionButtons(container,target,data) {
    container.replaceChildren();
    const counts = new Map(data.reactions.filter(r=>r.target===target).map(r=>[r.kind,r.count]));
    const active = data.selection?.[target]?.kind ?? null;
    const summary = node("span","","jei-reaction-count");
    const total = [...counts.values()].reduce((sum,count) => sum + count,0);
    for (const kind of kinds) {
      if (!counts.has(kind)) continue;
      const symbol = icon(kind);
      symbol.title = `${copy[kind]} · ${numberFormat.format(counts.get(kind))}`;
      summary.append(symbol," ");
    }
    summary.append(`${numberFormat.format(total)} ${total === 1 && copy.singular ? copy.singular : copy.count}`);
    summary.setAttribute("aria-label",[`${total} ${total === 1 && copy.singular ? copy.singular : copy.count}`,
      ...kinds.filter(kind => counts.has(kind)).map(kind => `${copy[kind]}: ${counts.get(kind)}`)].join(", "));
    if (!writable || !reader) {
      if (total) container.append(summary);
      if (writable && target === "article") container.append(node("span",copy.reaction_unavailable,"jei-notice"));
      return;
    }

    const control = node("div","","jei-reaction-control");
    control.dataset.reactionTarget = target;
    const main = node("button","","jei-reaction-main");
    main.type = "button";
    main.append(icon(active ?? "like")," " + copy[active ?? "like"]);
    main.title = active ? copy.remove : copy.like;
    main.setAttribute("aria-pressed",String(!!active));
    main.addEventListener("click",() => { hidePicker(); react(target,active ?? "like"); });
    const options = node("button","▾","jei-reaction-options");
    options.type = "button";
    options.setAttribute("aria-label",copy.options);
    options.setAttribute("aria-expanded","false");
    options.title = copy.options;
    const picker = node("div","","jei-reaction-picker");
    picker.hidden = true;
    picker.setAttribute("role","group");
    picker.setAttribute("aria-label",copy.options);
    function showPicker(focus = false) {
      hidePicker();
      openPicker = {control,picker,options};
      picker.hidden = false;
      options.setAttribute("aria-expanded","true");
      if (focus) picker.querySelector("button").focus();
    }
    for (const kind of kinds) {
      const choice = node("button",reactionIcons[kind]);
      choice.type = "button";
      choice.title = copy[kind];
      choice.setAttribute("aria-label",copy[kind]);
      choice.setAttribute("aria-pressed",String(active === kind));
      choice.addEventListener("click",() => {
        hidePicker();
        main.focus({preventScroll:true});
        react(target,kind);
      });
      picker.append(choice);
    }
    options.addEventListener("click",event => {
      if (picker.hidden) showPicker(event.detail === 0);
      else hidePicker();
    });
    control.addEventListener("pointerenter",event => { if (event.pointerType === "mouse") showPicker(); });
    control.addEventListener("pointerleave",event => {
      if (event.pointerType === "mouse" && !picker.contains(document.activeElement)) hidePicker();
    });
    control.addEventListener("keydown",event => {
      if (event.key !== "Escape" || picker.hidden) return;
      event.stopPropagation();
      hidePicker();
      options.focus();
    });
    control.append(main,options,picker);
    container.append(control,summary);
  }
  const timeFormat = new Intl.DateTimeFormat(l === "tr" ? "tr-TR" : "en-GB",{dateStyle:"medium",timeStyle:"short"});
  function render(data) {
    hidePicker();
    reactionButtons(articleActions,"article",data);
    more.hidden = !data.nextCursor;
    thread.replaceChildren();
    if (!data.comments.length) thread.append(node("p",copy.none,"jei-empty"));
    const children = new Map();
    for (const item of data.comments) {
      const siblings = children.get(item.parent_id) ?? [];
      siblings.push(item);
      children.set(item.parent_id,siblings);
    }
    function branch(parent, level) {
      const list = node("ul","","jei-comments-list");
      for (const item of children.get(parent) ?? []) {
        const row = node("li","","jei-comment");
        const byline = node("header");
        byline.append(node("strong",item.display_name));
        if (item.identity_role === "founder" || item.identity_role === "moderator") {
          byline.append(node("span",item.identity_role === "founder" ? copy.found : copy.mod,"jei-verified"));
        }
        const dt = new Date(item.created_at);
        const time = node("time",timeFormat.format(dt));
        time.dateTime = item.created_at;
        byline.append(time);
        row.append(byline,node("p",item.message,"jei-message"));
        const actions = node("div","","jei-reactions");
        reactionButtons(actions,item.id,data);
        if (level < 3 && writable) {
          const b = node("button",copy.reply);
          b.type="button";
          b.addEventListener("click",() => setReply(item));
          actions.append(b);
        }
        row.append(actions);
        if (children.has(item.id)) row.append(branch(item.id,level+1));
        list.append(row);
      }
      return list;
    }
    if (children.has(null)) thread.append(branch(null,0));
  }
  more.addEventListener("click",async () => {
    if (more.disabled || !visibleThread?.nextCursor) return;
    more.disabled = true;
    try {
      const next = await get(visibleThread.nextCursor);
      visibleThread = {...next,comments:[...visibleThread.comments,...next.comments]};
      render(visibleThread);
      if (more.hidden) {
        thread.tabIndex = -1;
        thread.focus();
      }
    } catch { status.textContent = copy.failed; }
    finally { more.disabled = false; }
  });
  try { visibleThread = await get(); render(visibleThread); }
  catch { status.textContent = copy.unavailable; }
}
for (const mount of document.querySelectorAll("[data-journal-id]")) setup(mount);
