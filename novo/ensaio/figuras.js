/* Desenhos inventados, só para o ensaio. */
(function () {
  function g(a, b) { return '<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>'; }
  var mar = '<path d="M0 66q12-5 25 0t25 0 25 0 25 0v34H0z" fill="#1c86a8"/><path d="M0 78q12-5 25 0t25 0 25 0 25 0v22H0z" fill="#13698a"/>';
  var F = [
    g('#ff9a5a', '#ffd9a0') + '<circle cx="50" cy="58" r="17" fill="#fff0c0"/>' + mar + '<path d="M40 74h30l-6 8H46z" fill="#5a2b17"/><path d="M54 26v46H34z" fill="#fff"/><path d="M57 34v38h16z" fill="#ff5a45"/>',
    g('#7fd0f5', '#d8f3ff') + mar + '<path d="M0 90q50-16 100 0v10H0z" fill="#f2d79b"/><path d="M62 90q-4-30 4-52" stroke="#7a4a21" stroke-width="5" fill="none"/><g fill="#1b8f4d"><path d="M66 38Q44 22 30 40q20-8 36-2z"/><path d="M66 38Q90 22 98 44q-14-12-32-6z"/><path d="M66 38Q56 14 74 6q-4 16-8 32z"/><path d="M66 38Q50 46 46 62q8-16 20-24z"/></g>',
    g('#ffc7d9', '#fff0f4') + '<path d="M32 52h36L50 94z" fill="#d9964a"/><path d="M36 60l22 14M42 74l20-14" stroke="#b5742e" stroke-width="2"/><circle cx="38" cy="44" r="15" fill="#7b4a2c"/><circle cx="62" cy="44" r="15" fill="#fff3d6"/><circle cx="50" cy="28" r="16" fill="#ff6f91"/><circle cx="50" cy="10" r="5" fill="#d3142f"/>',
    g('#3f7fd8', '#a7d2ff') + '<path d="M50 12 74 40 50 78 26 40z" fill="#ffcc33"/><path d="M50 12v66M26 40h48" stroke="#b36b00" stroke-width="2"/><path d="M50 12 74 40H50z" fill="#ff5a45"/><path d="M26 40h24v38z" fill="#19a974"/><path d="M50 78q-10 8 0 12t4 10" stroke="#fff" stroke-width="2" fill="none"/>',
    g('#14204f', '#4c3a8c') + '<path d="M50 14q16 18 12 48H38q-4-30 12-48z" fill="#f4f6fb"/><circle cx="50" cy="38" r="7" fill="#58b8f2"/><path d="M38 50 26 68l12-4zM62 50l12 18-12-4z" fill="#ff5a45"/><path d="M43 64h14l-7 24z" fill="#ffb42e"/><g fill="#fff"><circle cx="16" cy="20" r="1.5"/><circle cx="82" cy="30" r="2"/><circle cx="78" cy="78" r="1.5"/><circle cx="18" cy="54" r="1.5"/></g>',
    g('#ffe08a', '#fff6d5') + '<path d="M12 40a38 38 0 0 0 76 0z" fill="#1f9d55"/><path d="M17 40a33 33 0 0 0 66 0z" fill="#fff"/><path d="M20 40a30 30 0 0 0 60 0z" fill="#ff4d5a"/><g fill="#3a1218"><ellipse cx="36" cy="50" rx="2" ry="3.5"/><ellipse cx="50" cy="56" rx="2" ry="3.5"/><ellipse cx="64" cy="50" rx="2" ry="3.5"/></g>',
    g('#0f7a57', '#7fd6a8') + '<path d="M50 30c22 0 30 14 30 30S66 86 50 86 20 76 20 60s8-30 30-30z" fill="#ff7a2f"/><path d="M50 32q-4-14 8-20" stroke="#5b3413" stroke-width="4" fill="none"/><path d="M56 22q16-12 26-2-12 10-26 2z" fill="#c8f08a"/><path d="M32 46q-6 10-3 22" stroke="#ffc08c" stroke-width="5" fill="none" stroke-linecap="round"/>',
    g('#2b1a5a', '#e0567a') + '<path d="M30 92V46l20-16 20 16v46z" fill="#fff3dc"/><path d="M26 48 50 26l24 22z" fill="#c8442c"/><path d="M50 10v18M44 16h12" stroke="#fff3dc" stroke-width="3"/><path d="M42 92V72a8 8 0 0 1 16 0v20z" fill="#5a3422"/><circle cx="50" cy="54" r="6" fill="#ffcf5a"/>',
    g('#f7b9a0', '#ffe9d6') + '<ellipse cx="50" cy="82" rx="34" ry="6" fill="#d89a80"/><path d="M22 50h56v30q-28 8-56 0z" fill="#8a4a2b"/><path d="M22 50q7 12 14 0 7 14 14 0 7 14 14 0 7 12 14 0v-8H22z" fill="#fff"/><path d="M36 42V26M50 42V22M64 42V26" stroke="#58b8f2" stroke-width="4"/><g fill="#ffb42e"><circle cx="36" cy="21" r="4"/><circle cx="50" cy="17" r="4"/><circle cx="64" cy="21" r="4"/></g>',
    g('#bfe8d0', '#f3fff6') + '<path d="M30 40q-14-20-4-26 10 2 14 18zM70 40q14-20 4-26-10 2-14 18z" fill="#e8a15a"/><circle cx="50" cy="54" r="29" fill="#f2b36c"/><path d="M34 60q16 24 32 0-4-8-16-8t-16 8z" fill="#fff3e2"/><circle cx="39" cy="48" r="4" fill="#2b1a12"/><circle cx="61" cy="48" r="4" fill="#2b1a12"/><path d="M45 58h10l-5 6z" fill="#2b1a12"/><path d="M50 64v6q-6 6-10 2M50 70q6 6 10 2" stroke="#2b1a12" stroke-width="2" fill="none"/>',
    g('#58b8f2', '#e9f8ff') + '<ellipse cx="50" cy="40" rx="27" ry="31" fill="#ff5a45"/><path d="M50 9q-15 30 0 62M50 9q15 30 0 62" stroke="#ffd98a" stroke-width="5" fill="none"/><path d="M38 68l5 12M62 68l-5 12" stroke="#6b4323" stroke-width="2"/><rect x="41" y="80" width="18" height="12" rx="2" fill="#8a5a2b"/><path d="M4 30q10-10 18 0zM78 74q10-10 18 0z" fill="#fff"/>',
    g('#2c1c12', '#7a4a28') + '<path d="M54 50 76 12l6 4-20 38z" fill="#3a2214"/><path d="M50 44c10-4 22 4 18 16-2 8-8 6-12 14-6 14-26 16-32 4s4-20 12-24c6-4 6-8 14-10z" fill="#e59a3c"/><circle cx="46" cy="66" r="7" fill="#2c1c12"/><path d="M42 76 78 14" stroke="#fff3d6" stroke-width="1.4"/>'
  ];
  var extra = [['#ffb42e', '#1546a0'], ['#16a36f', '#fff3d6'], ['#ff5a45', '#ffd98a'], ['#8d4fc4', '#ffd98a'], ['#0a2658', '#6ea6ea'], ['#fff3d6', '#ff5a45']].map(function (c, i) {
    var p = ''; for (var k = 0; k < 6 + i; k++) p += '<ellipse cx="50" cy="28" rx="' + (11 - i * .6) + '" ry="20" fill="' + c[1] + '" transform="rotate(' + (360 / (6 + i) * k) + ' 50 50)"/>';
    return '<rect width="100" height="100" fill="' + c[0] + '"/>' + p + '<circle cx="50" cy="50" r="12" fill="' + c[0] + '"/>';
  });
  function rosto(f, pele, cab, roupa, longo, oculos) {
    return g(f[0], f[1]) + (longo ? '<path d="M24 50q-4-36 26-36t26 36v36H24z" fill="' + cab + '"/>' : '') + '<path d="M14 100q4-26 36-26t36 26z" fill="' + roupa + '"/><path d="M42 62h16v16q-8 6-16 0z" fill="' + pele + '"/><ellipse cx="50" cy="46" rx="19" ry="23" fill="' + pele + '"/><path d="M30 46q-3-26 20-28 24 2 20 28-3-14-12-16-14 6-28 16z" fill="' + cab + '"/><circle cx="43" cy="47" r="2.4" fill="#231510"/><circle cx="57" cy="47" r="2.4" fill="#231510"/><path d="M42 57q8 8 16 0z" fill="#fff" stroke="#8a3b2b" stroke-width="1"/>' + (oculos ? '<g fill="none" stroke="#1c2b4d" stroke-width="2"><circle cx="43" cy="47" r="6.5"/><circle cx="57" cy="47" r="6.5"/><path d="M49.5 47h1"/></g>' : '');
  }
  var R = [
    ['Lia', rosto(['#ffb42e', '#ffe3a6'], '#9a5f3c', '#2a1710', '#16a36f', true)], ['Beto', rosto(['#6ea6ea', '#d5e8ff'], '#e8b48a', '#5b3a1e', '#ff5a45')],
    ['Duda', rosto(['#ff8f7d', '#ffd9d0'], '#c68453', '#1a0f0b', '#1546a0', true, true)], ['Caio', rosto(['#58c79a', '#d3f5e4'], '#6b3f28', '#140b08', '#ffb42e')],
    ['Nina', rosto(['#b58ae0', '#ecdcff'], '#f0c6a2', '#c9682c', '#0c3178', true)], ['Tom', rosto(['#ffd98a', '#fff3d6'], '#d79a6c', '#8c8c94', '#6b2f8f', false, true)]
  ];
  function url(s) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="480" height="480">' + s + '</svg>'); }
  window.FIGURAS = F.concat(extra).map(url);
  window.GENTE = R.map(function (r) { return { nome: r[0], foto: url(r[1]) }; });
})();
