/* Masm3 Interactive Anatomical Diagram Viewport (Zoom / Pan / Pinch / Accurate Hit Testing) */
const Masm3Diagram = (() => {
  function mount(containerEl, diagram, options = {}) {
    const mode = options.mode || 'unlabeled'; // 'labeled' | 'unlabeled'
    const src = mode === 'labeled' ? diagram.labeledImg : diagram.unlabeledImg;
    const interactiveBadges = options.badges || []; // [{ num, x, y, state, label }]
    const onBadgeClick = options.onBadgeClick || null;
    const onStageClick = options.onStageClick || null; // (pctX, pctY) => void
    const crosshair = Boolean(options.crosshair);

    let scale = 1;
    let tx = 0;
    let ty = 0;
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    let activePointers = new Map();
    let pinchStartDist = 0;
    let pinchStartScale = 1;

    containerEl.innerHTML = `
      <div class="diagram-viewer-card">
        <div class="diagram-toolbar">
          <div class="btn-row" style="gap:0.35rem;">
            <button type="button" class="btn btn-outline btn-sm" data-zoom="in" title="تكبير">+</button>
            <button type="button" class="btn btn-outline btn-sm" data-zoom="out" title="تصغير">−</button>
            <button type="button" class="btn btn-outline btn-sm" data-zoom="reset" title="إعادة ضبط">إعادة ضبط</button>
            <span class="tag pg" data-zoom-label>100%</span>
          </div>
          <span style="font-size:0.78rem; color:var(--text-soft);">اسحب للتحريك · قرّب للتكبير</span>
        </div>
        <div class="diagram-stage ${crosshair ? 'crosshair' : ''}" data-stage>
          <div class="diagram-transform" data-transform>
            <img src="${src}" alt="${diagram.nameEn}" class="diagram-img" draggable="false" data-img />
            <div data-overlay></div>
          </div>
        </div>
      </div>
    `;

    const stage = containerEl.querySelector('[data-stage]');
    const xf = containerEl.querySelector('[data-transform]');
    const img = containerEl.querySelector('[data-img]');
    const overlay = containerEl.querySelector('[data-overlay]');
    const zoomLabel = containerEl.querySelector('[data-zoom-label]');

    function clampPan() {
      const limitX = Math.max(80, stage.clientWidth * (scale - 0.65));
      const limitY = Math.max(80, stage.clientHeight * (scale - 0.65));
      tx = Math.max(-limitX, Math.min(limitX, tx));
      ty = Math.max(-limitY, Math.min(limitY, ty));
    }

    function applyTransform() {
      clampPan();
      xf.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    }

    function setZoom(next) {
      scale = Math.max(0.8, Math.min(4.2, next));
      if (scale <= 1.01) { tx = 0; ty = 0; }
      applyTransform();
    }

    containerEl.querySelector('[data-zoom="in"]').addEventListener('click', () => setZoom(scale + 0.35));
    containerEl.querySelector('[data-zoom="out"]').addEventListener('click', () => setZoom(scale - 0.35));
    containerEl.querySelector('[data-zoom="reset"]').addEventListener('click', () => { scale = 1; tx = 0; ty = 0; applyTransform(); });

    // Mouse wheel zoom
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      setZoom(scale + delta);
    }, { passive: false });

    // Pointer events for drag + pinch + accurate click/tap
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.diag-badge')) return;
      stage.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        startTx = tx;
        startTy = ty;
        stage.classList.add('grabbing');
      } else if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartScale = scale;
      }
    });

    stage.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStartDist > 10) {
          setZoom(pinchStartScale * (dist / pinchStartDist));
        }
        moved = true;
        return;
      }
      if (dragging && activePointers.size === 1) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.hypot(dx, dy) > 6) moved = true;
        tx = startTx + dx;
        ty = startTy + dy;
        applyTransform();
      }
    });

    function endPointer(e) {
      const wasClick = activePointers.size === 1 && dragging && !moved;
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        dragging = false;
        stage.classList.remove('grabbing');
      }
      if (wasClick && onStageClick) {
        // Compute normalized coordinates relative to the actual rendered image rect (handles ANY zoom/pan/orientation!)
        const rect = img.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const pctX = ((e.clientX - rect.left) / rect.width) * 100;
          const pctY = ((e.clientY - rect.top) / rect.height) * 100;
          if (pctX >= 0 && pctX <= 100 && pctY >= 0 && pctY <= 100) {
            onStageClick(pctX, pctY);
          }
        }
      }
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);

    function renderBadges(badgesList) {
      overlay.querySelectorAll('.diag-badge').forEach(n => n.remove());
      badgesList.forEach(b => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `diag-badge ${b.state || ''}`;
        el.style.left = `${b.x}%`;
        el.style.top = `${b.y}%`;
        el.textContent = b.num;
        el.setAttribute('aria-label', b.ariaLabel || `Part ${b.num}`);
        if (onBadgeClick) {
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            onBadgeClick(b);
          });
        }
        overlay.appendChild(el);
      });
    }

    function setMarkers(markersList) {
      overlay.querySelectorAll('.diag-marker').forEach(n => n.remove());
      markersList.forEach(m => {
        const el = document.createElement('div');
        el.className = `diag-marker ${m.cls || 'hit-target'}`;
        el.style.left = `${m.x}%`;
        el.style.top = `${m.y}%`;
        overlay.appendChild(el);
      });
    }

    renderBadges(interactiveBadges);

    return {
      renderBadges,
      setMarkers,
      resetView: () => { scale = 1; tx = 0; ty = 0; applyTransform(); },
      setZoom,
    };
  }

  return { mount };
})();
