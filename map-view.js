// Draws the map as SVG and handles dragging, zooming and tapping routes.
const MapView = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const LANE_GAP = 7.6;        // how far each track of a pair sits from the middle
  const END_GAP = 10;          // space left around the city dots
  let svg, world, layers = {};
  let view = { k: 1, x: 0, y: 0 };
  let onTap = () => {};
  let listening = false;
  const lines = [];            // per route: end points after the lane offset

  const make = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    if (parent) parent.appendChild(el);
    return el;
  };

  function init(element, tap) {
    svg = element;
    onTap = tap;
    svg.textContent = '';
    lines.length = 0;
    svg.setAttribute('aria-label', `Map of ${BOARD.name} cities and train routes`);
    world = make('g', { id: 'world' }, svg);
    make('path', { d: BOARD.land, class: 'land' }, world);
    make('path', { d: BOARD.borders, class: 'borders' }, world);
    for (const name of ['plan', 'tracks', 'cities', 'labels', 'ride']) layers[name] = make('g', { class: name }, world);

    for (const r of BOARD.routes) drawTrack(r);
    for (const [code, c] of Object.entries(BOARD.cities)) {
      make('circle', { cx: c.x, cy: c.y, r: 5.6, class: 'city', 'data-city': code }, layers.cities);
      const side = { N: [0, -11, 'middle'], S: [0, 11, 'middle'], E: [11, 0, 'start'], W: [-11, 0, 'end'] }[c.label];
      const text = make('text', { x: c.x + side[0], y: c.y + side[1], 'text-anchor': side[2], class: `label side-${c.label}`, 'data-city': code }, layers.labels);
      text.textContent = c.name;
    }
    if (!listening) {            // a second game reuses the same element
      listening = true;
      listen();
      new ResizeObserver(() => { if (svg.clientWidth) { if (fitted) whole(); else keepInside(); } }).observe(svg);
    }
  }

  function drawTrack(r) {
    const a = BOARD.cities[r.a], b = BOARD.cities[r.b];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / dist, uy = (b.y - a.y) / dist;
    const off = r.lanes === 1 ? 0 : (r.lane ? LANE_GAP : -LANE_GAP);
    const start = { x: a.x + ux * END_GAP - uy * off, y: a.y + uy * END_GAP + ux * off };
    const size = (dist - END_GAP * 2) / r.len;
    let angle = Math.atan2(uy, ux) * 180 / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
    lines[r.id] = { x1: start.x, y1: start.y, x2: start.x + ux * size * r.len, y2: start.y + uy * size * r.len };

    const g = make('g', { class: 'route', 'data-route': r.id }, layers.tracks);
    make('line', { ...lines[r.id], class: 'halo' }, g);
    const color = Art.COLORS[r.color];
    for (let i = 0; i < r.len; i++) {
      const cx = start.x + ux * size * (i + 0.5), cy = start.y + uy * size * (i + 0.5);
      const slot = make('g', { class: 'slot', transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${angle.toFixed(1)})` }, g);
      const w = size - 2.6;
      slot.dataset.w = w;
      make('rect', { x: -w / 2, y: -5, width: w, height: 10, rx: 2.4, class: 'bed', fill: color.fill }, slot);
    }
  }

  // Put a player's train cars on a route. `drop` animates them landing one at a time.
  function build(routeId, playerColor, drop) {
    const g = layers.tracks.querySelector(`[data-route="${routeId}"]`);
    g.classList.add('built');
    g.style.setProperty('--livery', playerColor);
    layers.tracks.appendChild(g);
    g.querySelectorAll('.slot').forEach((slot, i) => {
      const w = +slot.dataset.w;
      const car = make('g', { class: 'train-car' }, slot);
      if (drop) { car.classList.add('drop'); car.style.animationDelay = `${i * 110}ms`; }
      make('rect', { x: -w / 2 - 0.4, y: -6.6, width: w + 0.8, height: 13.2, rx: 3, class: 'body' }, car);
      make('rect', { x: -w / 2 + 2.6, y: -2.4, width: w - 5.2, height: 4.8, rx: 1.4, class: 'roof' }, car);
    });
  }

  function sync(state, drop) {
    BOARD.routes.forEach((r) => {
      const owner = state.owner[r.id];
      const g = layers.tracks.querySelector(`[data-route="${r.id}"]`);
      const built = g.classList.contains('built');
      if (owner !== null && !built) build(r.id, state.players[owner].color, drop);
      if (owner === null && built) {                 // stepping back in time for a replay
        g.classList.remove('built');
        g.querySelectorAll('.train-car').forEach((car) => car.remove());
      }
      const blocked = owner === null && Rules.twins(r).some((t) => state.owner[t.id] !== null) && state.players.length < 4;
      g.classList.toggle('blocked', blocked);
    });
  }

  const mark = (cls, ids) => layers.tracks.querySelectorAll('.route').forEach((g) => g.classList.toggle(cls, ids.has(+g.dataset.route)));

  // cities: { SEA: 'open' | 'done' }
  function markCities(cities) {
    svg.querySelectorAll('[data-city]').forEach((el) => {
      const kind = cities[el.dataset.city];
      el.classList.toggle('want', kind === 'open');
      el.classList.toggle('reached', kind === 'done');
    });
  }
  const markGoals = (codes) => svg.querySelectorAll('[data-city]').forEach((el) => el.classList.toggle('goal', codes.includes(el.dataset.city)));

  // Shade the ways to finish a ticket: { main, others } from Rules.waysToFinish, or null for none.
  // The most direct way is dark. Others get lighter the longer the detour, then drop out.
  function showPlan(plan) {
    layers.plan.textContent = '';
    svg.classList.toggle('planning', !!plan);
    if (!plan) return;
    const limit = Math.max(4, Math.round(plan.cars * 0.45));
    const band = (id, opacity, cls) => {
      const r = BOARD.routes[id], a = BOARD.cities[r.a], b = BOARD.cities[r.b];
      make('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: cls, 'stroke-width': r.lanes > 1 ? 34 : 24, opacity }, layers.plan);
    };
    plan.others.filter((o) => o.extra <= limit).sort((x, y) => y.extra - x.extra)
      .forEach((o) => band(o.route, (0.48 - 0.32 * (o.extra / limit)).toFixed(2), 'way'));
    plan.main.forEach((id) => band(id, 1, 'way main'));
  }

  // ---------- a little train rides a finished ticket ----------
  function ride(path, color) {
    if (!path.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    // Follow the actual tracks, city to city.
    const points = [BOARD.cities[path[0].from]];
    for (const step of path) {
      const l = lines[step.route.id];
      const ends = [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }];
      if (step.route.a !== step.from) ends.reverse();
      points.push(...ends, BOARD.cities[step.to]);
    }
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    const total = cum.at(-1);
    const at = (d) => {
      const c = Math.max(0, Math.min(total, d));
      let i = 1;
      while (i < cum.length - 1 && cum[i] < c) i++;
      const p = points[i - 1], q = points[i], f = (c - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
      return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, a: Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI };
    };
    const train = [0, 1, 2, 3].map((i) => {
      const g = make('g', { class: 'rider' }, layers.ride);
      make('rect', { x: -10, y: -7.5, width: 20, height: 15, rx: 4, fill: i ? color : '#f0b43c' }, g);
      if (i) make('rect', { x: -6, y: -2.6, width: 12, height: 5.2, rx: 1.5, fill: '#fff', opacity: 0.6 }, g);
      else make('circle', { cx: 4.5, cy: 0, r: 3, fill: '#1d2226' }, g);
      return g;
    });
    const length = Math.min(4200, 1100 + total * 3.4);
    const begin = performance.now();
    return new Promise((resolve) => {
      const frame = (now) => {
        const t = Math.min(1, (now - begin) / length);
        const ease = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
        train.forEach((g, i) => {
          const d = ease * (total + 66) - i * 22;
          const p = at(d);
          g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.a})`);
          g.style.opacity = d <= 0 || d >= total ? 0 : 1;
        });
        if (t < 1) requestAnimationFrame(frame);
        else { layers.ride.textContent = ''; resolve(); }
      };
      requestAnimationFrame(frame);
    });
  }

  // ---------- pan and zoom ----------
  let covered = 0;           // pixels at the bottom hidden behind a panel
  const room = () => Math.max(80, svg.clientHeight - covered);
  const fitScale = () => Math.min(svg.clientWidth / BOARD.width, room() / BOARD.height);
  const MAX = 3;
  let fitted = false;        // showing the whole map, and should stay that way if the window changes

  function apply() {
    world.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
    svg.style.setProperty('--k', view.k);
    svg.classList.toggle('far', view.k < 0.56);
  }

  // Keep the map from being dragged out of sight. `slack` is how far past its edge it may go,
  // as a fraction of the window, so you can always pull a corner clear of buttons and panels.
  function keepInside(slack = 0.4) {
    view.k = Math.max(fitScale(), Math.min(MAX, view.k));
    for (const [axis, size, space] of [['x', BOARD.width, svg.clientWidth], ['y', BOARD.height, room()]]) {
      const extra = space - size * view.k, give = space * slack;
      const [low, high] = extra >= 0 ? [extra / 2 - give, extra / 2 + give] : [extra - give, give];
      view[axis] = Math.max(low, Math.min(high, view[axis]));
    }
    fitted = false;
    apply();
  }
  // Something now covers the bottom of the map (or nothing does): use the room that's left.
  function cover(pixels) {
    covered = pixels;
    svg.parentNode.style.setProperty('--covered', `${pixels}px`);
    if (fitted) whole(); else keepInside();
  }
  const getView = () => ({ ...view, fitted });
  function setView(v) { view = { k: v.k, x: v.x, y: v.y }; if (v.fitted) whole(); else keepInside(); }

  function zoomAt(px, py, factor) {
    const k = Math.max(fitScale(), Math.min(MAX, view.k * factor));
    view.x = px - (px - view.x) * (k / view.k);
    view.y = py - (py - view.y) * (k / view.k);
    view.k = k;
    keepInside();
  }
  const zoom = (factor) => zoomAt(svg.clientWidth / 2, room() / 2, factor);

  function whole() {
    view.k = fitScale();
    keepInside(0);
    fitted = true;
  }

  // A comfortable starting zoom: the whole map on a big screen, closer in on a phone.
  function comfortable(cities) {
    const fit = fitScale();
    const fill = Math.max(svg.clientWidth / BOARD.width, svg.clientHeight / BOARD.height);
    view.k = Math.max(fit, Math.min(fill, 0.68));
    const pts = cities.map((c) => BOARD.cities[c]);
    centerOn(pts.length ? pts : [{ x: BOARD.width / 2, y: BOARD.height / 2 }]);
  }
  function centerOn(pts) {
    const x = pts.reduce((n, p) => n + p.x, 0) / pts.length, y = pts.reduce((n, p) => n + p.y, 0) / pts.length;
    view.x = svg.clientWidth / 2 - x * view.k;
    view.y = room() / 2 - y * view.k;
    keepInside(0);
  }

  // Zoom so that these cities are all in view.
  function frame(codes) {
    const pts = codes.map((c) => BOARD.cities[c]);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs) + 110, h = Math.max(...ys) - Math.min(...ys) + 110;
    view.k = Math.max(fitScale(), Math.min(1.6, svg.clientWidth / w, room() / h));
    centerOn([{ x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 }]);
  }

  // Scroll just enough to show a route (used when a computer player builds off screen).
  function reveal(routeId) {
    const l = lines[routeId];
    const x = (l.x1 + l.x2) / 2 * view.k + view.x, y = (l.y1 + l.y2) / 2 * view.k + view.y;
    if (x > 30 && y > 30 && x < svg.clientWidth - 30 && y < room() - 30) return;
    centerOn([{ x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 }]);
  }

  function listen() {
    const fingers = new Map();
    let moved = 0;
    const local = (e) => { const b = svg.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    svg.addEventListener('pointerdown', (e) => {
      if (!fingers.size) moved = 0;
      fingers.set(e.pointerId, local(e));
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = local(e);
      const other = [...fingers.entries()].find(([id]) => id !== e.pointerId);
      moved += Math.hypot(now.x - was.x, now.y - was.y);
      if (other) {
        moved = 99;
        const o = other[1];
        const factor = Math.hypot(now.x - o.x, now.y - o.y) / (Math.hypot(was.x - o.x, was.y - o.y) || 1);
        zoomAt((now.x + o.x) / 2, (now.y + o.y) / 2, factor);
      } else if (moved > 6) {
        view.x += now.x - was.x; view.y += now.y - was.y;
        keepInside();
      }
      fingers.set(e.pointerId, now);
    });
    svg.addEventListener('pointerup', (e) => {
      const p = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (p && moved <= 6) onTap(nearest(p));
    });
    svg.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006));
    }, { passive: false });
  }

  // Which route did they tap? The closest one, as long as it's within a fingertip.
  function nearest(p) {
    const x = (p.x - view.x) / view.k, y = (p.y - view.y) / view.k;
    let best = null, bestDist = Math.max(10, 22 / view.k);
    lines.forEach((l, id) => {
      const dx = l.x2 - l.x1, dy = l.y2 - l.y1;
      const t = Math.max(0, Math.min(1, ((x - l.x1) * dx + (y - l.y1) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(x - l.x1 - t * dx, y - l.y1 - t * dy);
      if (d < bestDist) { best = id; bestDist = d; }
    });
    return best;
  }

  return { init, build, sync, mark, markCities, markGoals, showPlan, ride, zoom, whole, comfortable, frame, reveal, cover, getView, setView };
})();
