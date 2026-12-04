(function () {
    'use strict';

    var LAD = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91 };
    var SNAKE = { 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 };
    var NAME = { a: 'أحمد', h: 'هبة' };
    var FACE = { a: 'face-a.jpg', h: 'face-h.jpg' };
    var BROKER = 'wss://broker.emqx.io:8084/mqtt';
    var app = document.getElementById('app');

    var me = localStorage.getItem('ahwe.me') || null;
    var mode = null;
    var code = null;
    var G = null;
    var net = null;
    var host = false;
    var screen = 'home';
    var busy = false;
    var toastMsg = null, toastT = 0;
    var deferredPrompt = null;
    var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

    function other(w) { return w === 'a' ? 'h' : 'a'; }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function toast(m) { toastMsg = m; toastT = Date.now(); render(); setTimeout(function () { if (Date.now() - toastT >= 2400) { toastMsg = null; render(); } }, 2500); }
    function genCode() {
        var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
        for (var i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)];
        return s;
    }

    /* ---------------- state ---------------- */
    function blank(c) {
        return { v: 2, code: c || '', phase: 'lobby', joined: { a: false, h: false }, pos: { a: 1, h: 1 },
            turn: 'h', card: null, used: [], winner: null, last: null, seq: 0, ts: Date.now() };
    }
    function pickCard(g) {
        var used = {};
        (g.used || []).forEach(function (id) { used[id] = 1; });
        var pool = (window.QBANK || []).filter(function (q) { return !used[q.id]; });
        if (!pool.length) pool = window.QBANK || [];
        var q = pool[Math.floor(Math.random() * pool.length)];
        g.used = (g.used || []).concat([q.id]).slice(-800);
        g.card = { id: q.id, t: q.t, s: q.s, c: q.c };
        return g;
    }

    /* ---------------- network ---------------- */
    function topic(c) { return 'ahwe2/' + c; }
    function connect(c, onState) {
        var client = window.mqtt.connect(BROKER, {
            clientId: 'ahwe_' + Math.random().toString(36).slice(2, 10),
            clean: true, reconnectPeriod: 2500, connectTimeout: 10000, keepalive: 30
        });
        var st = { client: client, ready: false, last: 0, got: false };
        client.on('connect', function () {
            st.ready = true;
            client.subscribe(topic(c), { qos: 0 });
            client.subscribe(topic(c) + '/join', { qos: 0 });
            if (!st.beat) st.beat = setInterval(function () { beat(st, c); }, 1800);
            render();
        });
        client.on('reconnect', function () { st.ready = false; render(); });
        client.on('close', function () { st.ready = false; render(); });
        client.on('error', function () { st.ready = false; render(); });
        client.on('message', function (t, payload) {
            try {
                var raw = payload.toString();
                if (t.slice(-5) === '/join') {
                    var j = JSON.parse(raw);
                    if (j && j.from && G && host && G.code === c) {
                        if (!G.joined[j.from]) { G.joined[j.from] = true; G.seq++; }
                        st.client.publish(topic(c), JSON.stringify(G), { qos: 0, retain: false });
                        render();
                    }
                    return;
                }
                var s = JSON.parse(raw);
                if (!s || s.v !== 2) return;
                st.got = true;
                onState(s);
            } catch (e) { }
        });
        return st;
    }
    function beat(st, c) {
        if (!st.ready || mode !== 'online' || code !== c) return;
        if (host) {
            if (G && G.code === c) { G.ts = Date.now(); st.client.publish(topic(c), JSON.stringify(G), { qos: 0, retain: false }); }
        } else if (!st.got) {
            st.client.publish(topic(c) + '/join', JSON.stringify({ from: me }), { qos: 0 });
        }
    }
    function publish() {
        if (mode !== 'online' || !net || !G) return;
        G.ts = Date.now();
        if (net.ready) net.client.publish(topic(code), JSON.stringify(G), { qos: 0, retain: true });
    }
    function commit() {
        if (mode === 'online') publish();
        render();
    }
    function onRemote(s) {
        if (!G || (s.seq || 0) >= (G.seq || 0)) {
            var wasJoin = G ? G.joined : null;
            G = s;
            if (screen === 'lobby' && G.phase === 'play') screen = 'game';
            if (!wasJoin || !wasJoin[me]) { if (G.joined[me] === false) { G.joined[me] = true; G.seq++; publish(); } }
            render();
        }
    }

    /* ---------------- actions ---------------- */
    function startLocal() {
        mode = 'local'; code = null;
        G = blank(''); G.phase = 'play'; G.joined = { a: true, h: true };
        G.turn = 'h'; pickCard(G); G.seq = 1;
        screen = 'game'; render();
    }
    function createRoom() {
        mode = 'online'; host = true; code = genCode();
        G = blank(code); G.joined[me] = true; G.seq = 1;
        net = connect(code, onRemote);
        screen = 'lobby';
        publish(); render();
    }
    function joinRoom(c) {
        mode = 'online'; host = false; code = c.toUpperCase().replace(/[^A-Z0-9]/g, '');
        G = null; screen = 'lobby';
        net = connect(code, onRemote);
        render();
        setTimeout(function () {
            if (screen === 'lobby' && !G) { toast('مفيش روم بالكود ده. اتأكد من الكود.'); screen = 'online'; render(); }
        }, 9000);
    }
    function startGame() {
        if (!G || !G.joined.a || !G.joined.h) return;
        if (mode === 'online' && !host) return;
        screen = 'game';
        G.phase = 'play'; G.turn = 'h'; G.pos = { a: 1, h: 1 }; G.winner = null; G.used = [];
        pickCard(G); G.seq++; commit();
    }
    function answer(ok) {
        if (busy || !G || G.phase !== 'play' || !G.card) return;
        busy = true;
        var who = G.turn;
        var from = G.pos[who];
        var to = ok ? from + (G.card.s || 1) : from - 1;
        if (to < 1) to = 1;
        var kind = null;
        if (LAD[to]) { to = LAD[to]; kind = 'ladder'; }
        else if (SNAKE[to]) { to = SNAKE[to]; kind = 'snake'; }
        G.pos = { a: who === 'a' ? to : G.pos.a, h: who === 'h' ? to : G.pos.h };
        G.last = { who: who, from: from, to: to, kind: kind, ok: ok };
        if (to >= 100) { G.winner = who; G.phase = 'end'; G.card = null; }
        else { G.turn = other(who); pickCard(G); }
        G.seq++;
        commit();
        busy = false;
        if (kind === 'ladder') toast('سلم! ' + NAME[who] + ' طلع لـ ' + to);
        else if (kind === 'snake') toast('حية! ' + NAME[who] + ' رجع لـ ' + to);
    }

    /* ---------------- board ---------------- */
    function cellRC(n) {
        var i = n - 1, rb = Math.floor(i / 10), off = i % 10;
        var col = (rb % 2 === 0) ? off : 9 - off;
        return { row: 9 - rb, col: col };
    }
    function center(n) {
        var p = cellRC(n);
        return { x: (p.col + 0.5) * 10, y: (p.row + 0.5) * 10 };
    }
    function boardSvg() {
        var parts = [];
        Object.keys(LAD).forEach(function (k) {
            var a = center(+k), b = center(LAD[k]);
            var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
            var nx = -dy / len * 0.9, ny = dx / len * 0.9;
            parts.push('<line x1="' + (a.x + nx) + '" y1="' + (a.y + ny) + '" x2="' + (b.x + nx) + '" y2="' + (b.y + ny) + '" stroke="#D9AE3C" stroke-width="1.1" stroke-linecap="round" opacity=".95"/>');
            parts.push('<line x1="' + (a.x - nx) + '" y1="' + (a.y - ny) + '" x2="' + (b.x - nx) + '" y2="' + (b.y - ny) + '" stroke="#D9AE3C" stroke-width="1.1" stroke-linecap="round" opacity=".95"/>');
            var steps = Math.max(3, Math.round(len / 3));
            for (var i = 1; i < steps; i++) {
                var t = i / steps;
                var px = a.x + dx * t, py = a.y + dy * t;
                parts.push('<line x1="' + (px + nx) + '" y1="' + (py + ny) + '" x2="' + (px - nx) + '" y2="' + (py - ny) + '" stroke="#E4C06A" stroke-width=".7" opacity=".9"/>');
            }
        });
        Object.keys(SNAKE).forEach(function (k) {
            var a = center(+k), b = center(SNAKE[k]);
            var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
            var ox = -dy / len * 5.5, oy = dx / len * 5.5;
            parts.push('<path d="M ' + a.x + ' ' + a.y + ' Q ' + (mx + ox) + ' ' + (my + oy) + ' ' + b.x + ' ' + b.y +
                '" fill="none" stroke="#C2456F" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>');
            parts.push('<circle cx="' + a.x + '" cy="' + a.y + '" r="1.5" fill="#B03A5B"/>');
        });
        return '<svg class="svg" viewBox="0 0 100 100" preserveAspectRatio="none">' + parts.join('') + '</svg>';
    }
    function boardHtml() {
        var cells = [];
        for (var n = 1; n <= 100; n++) {
            var p = cellRC(n);
            var cls = 'cell' + ((p.row + p.col) % 2 ? ' alt' : '');
            if (LAD[n]) cls += ' ladder';
            if (SNAKE[n]) cls += ' snake';
            if (n === 100) cls += ' goal';
            cells.push({ n: n, row: p.row, col: p.col, html: '<div class="' + cls + '" style="grid-row:' + (p.row + 1) + ';grid-column:' + (p.col + 1) + '"><span class="n">' + n + '</span></div>' });
        }
        var sameCell = G.pos.a === G.pos.h;
        function tok(w) {
            var c = center(G.pos[w]);
            var dx = sameCell ? (w === 'a' ? -1.6 : 1.6) : 0;
            var dy = sameCell ? (w === 'a' ? -1.6 : 1.6) : 0;
            return '<div class="token ' + w + '" style="left:' + (c.x + dx) + '%;top:' + (c.y + dy) + '%"><img src="' + FACE[w] + '" alt="' + NAME[w] + '"></div>';
        }
        return '<div class="boardwrap"><div class="board">' + cells.map(function (c) { return c.html; }).join('') +
            boardSvg() + '<div class="tokens">' + tok('a') + tok('h') + '</div></div></div>';
    }

    /* ---------------- screens ---------------- */
    function hero(title, sub) {
        return '<div class="hero"><div class="balloons"><span class="b1"></span><span class="b2"></span><span class="b3"></span><span class="b4"></span></div>' +
            '<div class="frame"><img src="face-both.jpg" alt=""></div>' +
            '<h1>' + (title || 'احمد &amp; هبه') + '</h1>' +
            '<div class="rule"><i></i>🌹<i></i></div>' +
            (sub ? '<div class="sub">' + sub + '</div>' : '') +
            '</div>';
    }
    function installBtn() {
        if (installed) return '';
        if (deferredPrompt) return '<button class="btn ghost" data-act="install">ثبّت اللعبة على شاشة التليفون</button>';
        return '';
    }

    function screenHome() {
        return hero('احمد &amp; هبه', 'لعبة الأسئلة') +
            '<div class="stack" style="margin-top:14px">' +
            '<button class="btn" data-act="go-online">العبوا أونلاين — كل واحد على موبايله</button>' +
            '<button class="btn gold" data-act="go-local">لعبة على تليفون واحد</button>' +
            installBtn() +
            '</div>' +
            '<p class="note">السلم بيطلعك، والحيّة بترجّعك. أول واحد يوصل ١٠٠ يكسب. كل سؤال واخد خطوات على قد قيمته.</p>';
    }

    function screenOnline() {
        return hero('روم جديد', 'اختار مين إنت، وبعدها اعمل روم أو ادخل بكود') +
            '<div class="stack" style="margin-top:14px">' +
            '<div class="row">' +
            '<button class="btn sm ' + (me === 'a' ? '' : 'gold') + '" data-act="who-a">أنا أحمد</button>' +
            '<button class="btn sm ' + (me === 'h' ? '' : 'gold') + '" data-act="who-h">أنا هبة</button>' +
            '</div>' +
            '<button class="btn" data-act="create"' + (me ? '' : ' disabled') + '>اعمل روم جديد</button>' +
            '<input class="field" id="codein" inputmode="text" maxlength="8" placeholder="الكود" value="' + (pendingCode || '') + '">' +
            '<button class="btn gold" data-act="join"' + (me ? '' : ' disabled') + '>ادخل بالكود</button>' +
            '<button class="linkbtn" data-act="home">رجوع</button>' +
            '</div>';
    }

    function screenLobby() {
        var body;
        if (!G) {
            body = '<div class="lobbybox"><div class="big">بندور على الروم…</div><p class="note">استنى لحظة.</p></div>';
        } else {
            var iAmHost = host;
            var bothIn = G.joined.a && G.joined.h;
            body = '<div class="lobbybox">' +
                '<div class="big">كود الروم</div>' +
                '<div class="code">' + esc(G.code || '—') + '</div>' +
                '<p class="note">ابعت الكود لهبة/لأحمد، أو ابعت اللينك اللي تحت.</p>' +
                '<div class="row" style="margin-top:10px">' +
                '<button class="btn sm gold" data-act="share">ابعت اللينك</button>' +
                '<button class="btn sm" data-act="copy">انسخ الكود</button>' +
                '</div>' +
                '<div style="margin-top:14px" class="stack">' +
                '<div class="pill">' + (G.joined.a ? '✓ ' : '… ') + 'أحمد</div>' +
                '<div class="pill">' + (G.joined.h ? '✓ ' : '… ') + 'هبة</div>' +
                '</div>' +
                (bothIn
                    ? (iAmHost
                        ? '<button class="btn ok" style="margin-top:14px;width:100%" data-act="start">يلا نبدأ</button>'
                        : '<p class="note" style="margin-top:14px">مستنيين اللي عمل الروم يدوس «يلا نبدأ».</p>')
                    : '<p class="note" style="margin-top:14px">اللعبة هتبدأ لما الاتنين يدخلوا.</p>') +
                '<button class="linkbtn" data-act="home">خروج</button>' +
                '</div>';
        }
        return hero('الروم', 'لما الاتنين يدخلوا، اللي عمل الروم يدوس «يلا نبدأ»') + '<div style="margin-top:14px">' + body + '</div>';
    }

    function screenGame() {
        var ans = G.turn, ask = other(G.turn);
        var iAmAsker = (mode === 'local') || (me === ask);
        var hud = '<div class="hud">' + ['a', 'h'].map(function (w) {
            return '<div class="pchip' + (w === ans ? ' on' : '') + '"><img src="' + FACE[w] + '" alt=""><div><div class="nm">' + NAME[w] + '</div>' +
                '<div class="ps">' + (w === ans ? 'بيجاوب' : 'بيسأل') + '</div></div><div class="num">' + G.pos[w] + '</div></div>';
        }).join('') + '</div>';
        var card = G.card ? ('<div class="qcard" style="--c:' + (G.card.c ? catColor(G.card.c) : '#B03A5B') + '">' +
            '<div class="qmeta"><span>' + esc(G.card.c || 'سؤال') + '</span><span class="steps">' + G.card.s + ' خطوات</span></div>' +
            '<div class="qtext">' + esc(G.card.t) + '</div></div>') : '';
        var acts;
        if (iAmAsker) {
            acts = '<div class="acts">' +
                '<button class="btn ok" data-act="yes">أه، جاوب صح</button>' +
                '<button class="btn no" data-act="no">لأ / مش عارف</button>' +
                '</div>';
        } else {
            acts = '<p class="note">' + NAME[ask] + ' بيسألك. جاوب بصوت عالي، وهو هيأكد الإجابة.</p>';
        }
        return hud + boardHtml() +
            '<p class="turnline">' + (mode === 'local' ? (NAME[ask] + ' يسأل ' + NAME[ans]) : (me === ask ? 'إنت اللي بتسأل ' + NAME[ans] : NAME[ask] + ' بيسألك')) + '</p>' +
            '<div class="cardbox">' + card + acts + '</div>';
    }

    function screenEnd() {
        var w = G.winner;
        return '<div class="hero" style="padding:26px 16px"><div class="balloons"><span class="b1"></span><span class="b2"></span><span class="b3"></span><span class="b4"></span></div>' +
            '<div class="frame"><img src="' + FACE[w] + '" alt=""></div>' +
            '<h1 style="font-size:44px">' + NAME[w] + ' كسب! 🏆</h1>' +
            '<div class="sub">أحمد ' + G.pos.a + ' — هبة ' + G.pos.h + '</div>' +
            '<div class="stack" style="margin-top:16px">' +
            '<button class="btn gold" data-act="again">لعبة جديدة</button>' +
            '<button class="btn ghost" data-act="home">الرئيسية</button>' +
            '</div></div>';
    }

    function catColor(c) {
        var map = { 'ذكرى': '#C2456F', 'أنا وإنت': '#B03A5B', 'بيتنا': '#2E9E88', 'الفلوس والشغل': '#C98A2A', 'العيلتين': '#7C6BA8', 'أحلامنا': '#3D7BB8', 'إيمان': '#4C8C5A', 'خلاف وحل': '#C4453A', 'عميق': '#6B4B8A', 'توقّع': '#8A5B6B' };
        return map[c] || '#B03A5B';
    }

    /* ---------------- render ---------------- */
    var pendingCode = null;
    function render() {
        var html;
        if (screen === 'home') html = screenHome();
        else if (screen === 'online') html = screenOnline();
        else if (screen === 'lobby') html = screenLobby();
        else if (screen === 'end' && G) html = screenEnd();
        else if (G && G.phase === 'end') html = screenEnd();
        else if (G) html = screenGame();
        else html = screenHome();

        var banner = '';
        if (mode === 'online' && net && !net.ready) banner = '<div class="offline">بنحاول نتصل تاني…</div>';
        app.innerHTML = banner + html + (toastMsg ? '<div class="toast">' + esc(toastMsg) + '</div>' : '');
    }

    /* ---------------- events ---------------- */
    app.addEventListener('click', function (ev) {
        var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
        if (!el) return;
        var act = el.getAttribute('data-act');
        if (act === 'home') { screen = 'home'; if (net && net.client) { try { net.client.end(true); } catch (e) { } } net = null; G = null; mode = null; render(); return; }
        if (act === 'go-online') { screen = 'online'; render(); return; }
        if (act === 'go-local') { startLocal(); return; }
        if (act === 'who-a') { me = 'a'; localStorage.setItem('ahwe.me', 'a'); render(); return; }
        if (act === 'who-h') { me = 'h'; localStorage.setItem('ahwe.me', 'h'); render(); return; }
        if (act === 'create') { createRoom(); return; }
        if (act === 'join') {
            var v = (document.getElementById('codein') || {}).value || '';
            v = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (v.length < 4) { toast('اكتب الكود صح'); return; }
            joinRoom(v); return;
        }
        if (act === 'start') { startGame(); return; }
        if (act === 'yes') { answer(true); return; }
        if (act === 'no') { answer(false); return; }
        if (act === 'again') { if (mode === 'online') { screen = 'lobby'; } else { startLocal(); } render(); return; }
        if (act === 'copy') { if (navigator.clipboard && G) navigator.clipboard.writeText(G.code).then(function () { toast('اتنسخ'); }, function () { toast('انسخه بإيدك: ' + G.code); }); return; }
        if (act === 'share') {
            var url = location.origin + location.pathname + '?room=' + (G ? G.code : '');
            var txt = 'يلا نلعب «احمد&هبه» — كود الروم: ' + (G ? G.code : '') + '\n' + url;
            if (navigator.share) { navigator.share({ title: 'احمد&هبه', text: txt, url: url }).catch(function () { }); }
            else { window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); }
            return;
        }
        if (act === 'install') {
            if (!deferredPrompt) return;
            deferredPrompt.prompt();
            deferredPrompt = null;
            return;
        }
    });

    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredPrompt = e; if (screen === 'home') render(); });
    window.addEventListener('appinstalled', function () { installed = true; deferredPrompt = null; render(); });

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
    }

    // deep link: ?room=CODE
    (function () {
        var m = /[?&]room=([A-Za-z0-9]+)/.exec(location.search);
        if (m) { pendingCode = m[1].toUpperCase(); screen = 'online'; }
    })();

    render();
})();
