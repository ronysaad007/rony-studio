/* Cover pictures: a small drawing for each kind of shoot, used until you add a photo of your own.
   Shared by the app and the client's page. */
'use strict';
const COVER_COLORS = [ // sky, middle, dark, light
  ['#e58a5e', '#a5523f', '#3a1a26', '#ffd9a0'], ['#2f5f5c', '#1e4342', '#0f2323', '#ffc46b'], ['#bba7d1', '#7a609c', '#33254c', '#fbe9d0'],
  ['#9cc9d6', '#5795a6', '#17323b', '#fff1d6'], ['#b4b884', '#737a45', '#2d3118', '#fff1c4'], ['#e3a29b', '#b05c67', '#43202f', '#ffe6d2'],
];
const COVER_SCENES = {
  wedding: c => `<circle cx="222" cy="86" r="40" fill="${c[3]}"/><path d="M0 138Q90 100 180 130T320 118V200H0z" fill="${c[1]}"/><path d="M0 166Q130 140 320 164V200H0z" fill="${c[2]}"/><g fill="${c[2]}"><circle cx="133" cy="92" r="8"/><path d="M125 102h16l3 62h-22z"/><circle cx="155" cy="96" r="7.500"/><path d="M149 105h12l18 59h-46z"/></g>`,
  baptism: c => `<path d="M100 200V96a60 60 0 0 1 120 0v104z" fill="${c[3]}"/><path d="M160 36v164M100 112h120" stroke="${c[1]}" stroke-width="5"/><path d="M0 168h320v32H0z" fill="${c[2]}"/><path d="M122 168q0 22 38 22t38-22z" fill="${c[1]}"/><path d="M112 160h96v9h-96z" fill="${c[1]}"/><path d="M160 70q-14 20 0 30 14-10 0-30z" fill="${c[0]}"/>`,
  portrait: c => `<circle cx="160" cy="98" r="78" fill="${c[3]}" opacity=".5"/><circle cx="160" cy="84" r="34" fill="${c[2]}"/><path d="M84 200q4-74 76-74t76 74z" fill="${c[2]}"/><path d="M188 70q14 34-10 52" fill="none" stroke="${c[3]}" stroke-width="4" stroke-linecap="round"/>`,
  event: c => `<path d="M0 26Q80 66 160 34T320 30" fill="none" stroke="${c[2]}" stroke-width="2.500"/><g fill="${c[3]}"><circle cx="36" cy="50" r="9"/><circle cx="92" cy="58" r="9"/><circle cx="152" cy="48" r="9"/><circle cx="214" cy="32" r="9"/><circle cx="276" cy="34" r="9"/></g><path d="M0 150q40-26 80-8t80-6 80 6 80-10v68H0z" fill="${c[1]}"/><g fill="${c[2]}"><circle cx="46" cy="142" r="15"/><circle cx="104" cy="132" r="17"/><circle cx="166" cy="144" r="15"/><circle cx="226" cy="130" r="17"/><circle cx="286" cy="144" r="15"/><path d="M18 200q0-42 28-42t28 42zM72 200q0-48 32-48t32 48zM138 200q0-40 28-40t28 40zM194 200q0-50 32-50t32 50zM258 200q0-40 28-40t28 40z"/></g>`,
  commercial: c => `<circle cx="160" cy="92" r="70" fill="${c[3]}" opacity=".6"/><path d="M84 150h152v50H84z" fill="${c[1]}"/><path d="M84 150h152v10H84z" fill="${c[3]}" opacity=".45"/><path d="M148 48h24v18q14 8 14 26v58h-52V92q0-18 14-26z" fill="${c[2]}"/><path d="M134 102h52v26h-52z" fill="${c[3]}"/><path d="M146 38h28v12h-28z" fill="${c[2]}"/>`,
  building: c => `<circle cx="70" cy="58" r="24" fill="${c[3]}"/><path d="M0 120h52V84h44v116H0z" fill="${c[1]}"/><path d="M106 200V46h62v154z" fill="${c[2]}"/><path d="M178 200v-92h56v92z" fill="${c[1]}"/><path d="M246 200V74h48v126z" fill="${c[2]}"/><g fill="${c[3]}"><path d="M118 62h12v12h-12zM142 62h12v12h-12zM118 90h12v12h-12zM142 118h12v12h-12zM118 146h12v12h-12zM256 92h10v10h-10zM274 118h10v10h-10zM256 144h10v10h-10zM192 126h12v12h-12zM212 152h12v12h-12z"/></g>`,
  music: c => `<g fill="${c[1]}"><rect x="28" y="96" width="16" height="64" rx="8"/><rect x="56" y="66" width="16" height="124" rx="8"/><rect x="84" y="86" width="16" height="84" rx="8"/><rect x="222" y="82" width="16" height="92" rx="8"/><rect x="250" y="58" width="16" height="140" rx="8"/><rect x="278" y="100" width="16" height="56" rx="8"/></g><rect x="138" y="32" width="46" height="84" rx="23" fill="${c[2]}"/><path d="M138 62h46M138 80h46" stroke="${c[0]}" stroke-width="4"/><path d="M122 92a39 39 0 0 0 78 0M161 132v40M136 174h50" fill="none" stroke="${c[2]}" stroke-width="8" stroke-linecap="round"/>`,
  phone: c => `<circle cx="160" cy="100" r="84" fill="${c[1]}"/><rect x="118" y="22" width="84" height="158" rx="16" fill="${c[2]}"/><path d="M146 78l38 23-38 23z" fill="${c[3]}"/><path d="M134 158h36" stroke="${c[3]}" stroke-width="5" stroke-linecap="round" opacity=".6"/>`,
  camera: c => `<circle cx="160" cy="100" r="86" fill="${c[1]}"/><circle cx="160" cy="100" r="62" fill="${c[2]}"/><circle cx="160" cy="100" r="38" fill="${c[1]}"/><circle cx="160" cy="100" r="20" fill="${c[2]}"/><circle cx="142" cy="80" r="10" fill="${c[3]}"/>`,
};
function coverArt(type, seed) {
  const t = String(type || '').toLowerCase();
  const k = /wedding|engage|couple/.test(t) ? 'wedding' : /bapt|church|commun/.test(t) ? 'baptism' : /portrait|editorial|fashion|model/.test(t) ? 'portrait' : /event|party|birthday|opening/.test(t) ? 'event'
    : /commerc|product|food/.test(t) ? 'commercial' : /estate|construct|interior|hotel/.test(t) ? 'building' : /music|video/.test(t) ? 'music' : /reel|influ|social|content/.test(t) ? 'phone' : 'camera';
  let h = 0; for (const ch of String(seed || t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = COVER_COLORS[h % COVER_COLORS.length];
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:${c[0]}">${COVER_SCENES[k](c)}</svg>`;
}
// Only a picture made by this app is ever shown as one.
const coverImg = d => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(d || '')) ? `<img src="${d}" alt="">` : '');
