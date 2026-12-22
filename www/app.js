// 문의를 화면 이동 없이 보낸다. 실패하면 쓴 내용이 그대로 남는다.
(function () {
  var form = document.getElementById('form'), say = document.getElementById('say'), done = document.getElementById('done');
  if (!form || !window.fetch || !window.AbortController) return;
  var button = form.querySelector('button'), label = button.textContent, busy = false;

  // 같은 문의를 다시 눌러도 메일이 두 통 가지 않게 하는 표. 내용을 고치면 새로 만든다.
  function newToken() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    form.elements.token.value = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  newToken();
  form.addEventListener('input', function () { if (!busy) newToken(); });

  function fail(message) {
    say.textContent = message + ' 쓰신 내용은 그대로 있습니다.';
    say.hidden = false;
    say.scrollIntoView({ block: 'nearest' });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) return;
    var body = new FormData(form), stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 80000);
    busy = true; button.disabled = true; button.textContent = '보내는 중입니다'; say.hidden = true;
    form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = true; });
    fetch(form.getAttribute('action'), { method: 'POST', body: body, headers: { Accept: 'application/json' }, signal: stop.signal })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok !== true || !data.number) { fail(data.message || '보내지 못했습니다.'); return; }
        document.getElementById('number').textContent = data.number;
        form.reset(); newToken(); form.hidden = true; done.hidden = false; done.focus();
      })
      .catch(function () { fail('접수됐는지 확인하지 못했습니다. 다시 보내기를 눌러주세요. 이미 접수됐다면 두 번 가지 않습니다.'); })
      .finally(function () {
        clearTimeout(timer); busy = false; button.disabled = false; button.textContent = say.hidden ? label : '다시 보내기';
        form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = false; });
      });
  });
  document.getElementById('again').addEventListener('click', function () { done.hidden = true; form.hidden = false; form.elements.name.focus(); });
})();

// 주문서. 인원과 안주를 고르면 3D 상이 차려지고 예약 양식에 적힌다. 3D가 없어도 쓸 수 있다.
(function () {
  var PEOPLE = [['혼자', 1], ['2명', 2], ['3명', 3], ['4명', 4], ['5명 이상', 6]];   // 뒤의 숫자는 3D 상에 앉는 사람 수
  var DISHES = 5;   // 사진 번호 1부터 5까지가 3D 상에 올라가는 안주 순서다.
  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var canvas = $('cv'), message = document.querySelector('[name=message]'), scene = null, people = 1, picked = [2, 1], filled = '', near = false, rain = true;

  function item(n) { return document.querySelector('#menu [data-photo="' + n + '"]'); }
  function name(n) { return item(n).querySelector('h3').textContent; }
  function price(n) { var p = item(n).querySelector('.p').textContent; return /^[\d,]+$/.test(p) ? Number(p.replace(/,/g, '')) : null; }
  function open(n) { return item(n) && !item(n).classList.contains('out'); }
  function draw() {
    var total = 0;
    picked.forEach(function (n) { var p = price(n); total = p === null || total === null ? null : total + p; });
    $('who').querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === people)); });
    $('dish').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(picked.indexOf(Number(b.dataset.n)) >= 0)); });
    $('total').textContent = total === null ? '가게에 문의' : total.toLocaleString('ko-KR') + '원';
    if (scene) scene.set(PEOPLE[people][1], picked.map(function (n) { return n - 1; }));
  }
  // 차림표가 바뀐 뒤에도 부른다. 빠지거나 품절된 안주는 고를 수 없다.
  window.refreshSlip = function () {
    var box = $('dish'); box.textContent = ''; picked = picked.filter(open);
    for (var n = 1; n <= DISHES; n++) if (item(n)) (function (n) {
      var b = document.createElement('button'), t = document.createElement('span'), p = document.createElement('b');
      b.type = 'button'; b.dataset.n = n; b.disabled = !open(n); t.textContent = name(n); p.textContent = item(n).querySelector('.p').textContent; b.append(t, p);
      b.addEventListener('click', function () { var i = picked.indexOf(n); if (i < 0) picked.push(n); else picked.splice(i, 1); draw(); }); box.appendChild(b);
    })(n);
    draw();
  };
  PEOPLE.forEach(function (p, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = p[0]; b.addEventListener('click', function () { people = i; draw(); }); $('who').appendChild(b); });
  $('near').addEventListener('click', function () { near = !near; scene.look(near); this.textContent = near ? '골목으로 물러나기' : '상 가까이 보기'; });
  $('rain').addEventListener('click', function () { rain = !rain; scene.rain(rain); this.textContent = rain ? '비 그치기' : '비 내리기'; });
  $('book').addEventListener('click', function () {
    var text = '인원: ' + PEOPLE[people][0] + '\n미리 고른 안주: ' + (picked.length ? picked.map(name).join(', ') : '가서 고를게요') + '\n날짜와 시간: ';
    if (!message.value || message.value === filled) { message.value = filled = text; message.dispatchEvent(new Event('input', { bubbles: true })); }
    $('kind').value = people === 4 ? '단체 예약' : '자리 예약'; $('ask').scrollIntoView();
  });
  // 미리 채운 글에 날짜와 시간을 적지 않으면 보내지 않는다.
  function check() { message.setCustomValidity(/날짜와 시간:\s*$/.test(message.value) ? '날짜와 시간을 적어 주세요.' : ''); }
  message.addEventListener('input', check); message.form.addEventListener('reset', function () { setTimeout(check); });
  function flat() { scene = null; root.classList.remove('d3'); $('see').hidden = true; }
  $('slip').hidden = false; window.refreshSlip();
  if (!root.classList.contains('d3')) return;
  function load() {
    var font = document.fonts ? Promise.race([document.fonts.load('40px "Dokdo"', '빗소리포차어묵끓는중막차확인잔치국수달걀찜김치전').catch(function () {}), new Promise(function (r) { setTimeout(r, 2500); })]) : null;
    Promise.all([import('./scene.js'), font]).then(function (all) { return all[0].start(canvas, { still: matchMedia('(prefers-reduced-motion: reduce)').matches, onLost: flat, shop: '빗소리 포차', names: ['국물떡볶이', '조개탕', '닭꼬치', '달걀말이', '수제비'] }); }).then(function (s) { scene = s; draw(); canvas.classList.add('on'); $('see').hidden = false; }).catch(flat);
  }
  if (document.readyState === 'complete') load(); else addEventListener('load', load);
})();

// 엑셀 파일이나 구글 시트에 적은 차림표와 소식을 보여준다. 읽지 못하면 index.html 에 적힌 내용이 그대로 남는다.
(function () {
  if (!window.fetch) return;
  var last = '';
  // 시트에 적힌 글은 태그로 해석하지 않고 글자로만 넣는다.
  function add(parent, tag, text, name) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (name) el.className = name;
    parent.appendChild(el);
    return el;
  }
  function drawMenu(items) {
    var big = document.getElementById('big'), rest = document.getElementById('rest'); big.textContent = rest.textContent = '';
    items.forEach(function (item) {
      var price = item.soldout ? '품절' : /^[\d,]+$/.test(item.price) ? Number(item.price.replace(/,/g, '')).toLocaleString('ko-KR') : item.price;
      if (item.photo) {
        var one = add(big, 'article'), img = add(one, 'img'), line = add(one, 'div'); one.dataset.photo = item.photo; if (item.soldout) one.className = 'out';
        img.alt = item.name; img.width = 900; img.height = 675; img.loading = 'lazy'; img.onerror = function () { img.remove(); }; img.src = 'menu-' + item.photo + '.jpg';
        add(line, 'h3', item.name); add(line, 'span', price, 'p'); add(one, 'p', item.text); return;
      }
      var li = add(rest, 'li'); add(li, 'b', item.name); add(li, 'span', price); if (item.text) add(li, 'small', item.text);
    });
    window.refreshSlip();
  }
  function drawNews(items) {
    var section = document.getElementById('news'), box = section.querySelector('.two > div'), notice = document.getElementById('notice'), top = null;
    box.textContent = ''; section.hidden = !items.length;
    document.querySelector('header nav a[href="#news"]').hidden = !items.length;
    items.forEach(function (item) {
      var one = add(box, 'details'), head = add(one, 'summary', item.title);
      if (item.date) add(head, 'span', item.date);
      if (item.text) add(one, 'p', item.text);
      if (item.top && !top) top = { title: item.title, one: one };
    });
    notice.hidden = !top;
    if (top) { notice.textContent = top.title; notice.onclick = function () { top.one.open = true; }; }
  }
  function draw(data) {
    var now = JSON.stringify([data.menu, data.news]);
    if (now !== last) { last = now; if (data.menu) drawMenu(data.menu); if (data.news) drawNews(data.news); }
    return data;
  }
  function read(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(draw); }
  // 읽어 둔 내용을 먼저 보여준다. 구글 시트를 쓰고 1분이 지난 것이면 시트를 다시 읽는다.
  read('content.php').then(function (data) { if (data.more) return read('content.php?refresh=1'); }).catch(function () {});
})();
