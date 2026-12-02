/*
 * Tactile interaction primitives for NeoSchola Landing.
 * Adapted from guanmo-ai/ui-moments (MIT License, Copyright (c) 2026 guanmo-ai).
 * Provides spring physics, rubber-band drag, leaf tabs, odometer reels,
 * notch slider, hold-to-confirm, swipe-to-confirm, scrub wave, and code shake.
 */
(function (global) {
  "use strict";

  var REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia(REDUCED_QUERY).matches);
  }

  function motionEnabled() {
    return !prefersReducedMotion();
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function rubberBand(value, min, max, limit) {
    var cap = typeof limit === "number" ? limit : 28;
    var edge = clamp(value, min, max);
    var excess = (value - edge) * 0.35;
    return edge + excess / (1 + Math.abs(excess) / cap);
  }

  function vibrateOnTouch(event) {
    if (event && event.pointerType === "touch" && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (err) {
        // Ignore unsupported haptics
      }
    }
  }

  // Interruptible damped spring sampled by wall-clock elapsed time
  function springValue(initial, paint) {
    var value = initial.slice();
    var frame = 0;

    function stop() {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function set(next) {
      stop();
      value = next.slice();
      paint(value);
    }

    function to(target, velocity) {
      stop();
      if (!motionEnabled()) {
        set(target);
        return;
      }
      var from = value.slice();
      var vel = velocity || [];
      var start = performance.now();

      function tick(now) {
        var time = Math.max(0, now - start) / 1000;
        if (!motionEnabled() || time >= 0.48) {
          set(target);
          return;
        }
        var decay = Math.exp(-15 * time);
        var cos = Math.cos(13 * time);
        var sin = Math.sin(13 * time);
        value = target.map(function (end, idx) {
          var distance = from[idx] - end;
          var speed = clamp(vel[idx] || 0, -1100, 1100);
          return end + decay * (distance * cos + ((speed + 15 * distance) / 13) * sin);
        });
        paint(value);
        frame = requestAnimationFrame(tick);
      }

      frame = requestAnimationFrame(tick);
    }

    return {
      get value() {
        return value;
      },
      set: set,
      to: to,
      stop: stop
    };
  }

  // Unified pointer drag that yields to vertical page scroll on touch unless horizontal wins
  function bindDrag(handle, handlers) {
    if (!handle) return function () {};
    var view = handle.ownerDocument.defaultView || global;
    var doc = handle.ownerDocument;
    var active = null;
    var horizontal = Boolean(handlers.horizontal);
    var nativeDrag = Boolean(handlers.native);
    var focusTarget = handlers.focusTarget || handle;

    function onPointerDown(event) {
      if (active || event.button !== 0 || !event.isPrimary || event.ctrlKey) return;
      var origin = event;
      var pendingTouch = horizontal && event.pointerType === "touch" && !nativeDrag;
      var started = false;
      var scrolledVertically = false;
      var samples = [{ x: event.clientX, y: event.clientY, time: event.timeStamp }];
      var token = {};
      active = token;

      function begin() {
        if (handlers.start && handlers.start(origin) === false) return false;
        started = true;
        handle.setAttribute("data-pointer-active", "");
        if (!nativeDrag) {
          try {
            focusTarget.focus({ preventScroll: true });
          } catch (err) {
            focusTarget.focus();
          }
          if (handle.setPointerCapture) {
            try {
              handle.setPointerCapture(origin.pointerId);
            } catch (err) {
              // Ignore synthetic pointer ids
            }
          }
        }
        return true;
      }

      function cleanupListeners() {
        view.removeEventListener("pointermove", onPointerMove, true);
        view.removeEventListener("pointerup", onPointerUp, true);
        view.removeEventListener("pointercancel", onPointerCancel, true);
        view.removeEventListener("lostpointercapture", onLostCapture, true);
        view.removeEventListener("contextmenu", onInterrupt, true);
        view.removeEventListener("blur", onInterrupt, false);
        view.removeEventListener("pagehide", onInterrupt, false);
        doc.removeEventListener("visibilitychange", onInterrupt, true);
      }

      function finish(ev, released) {
        if (active !== token) return;
        active = null;
        cleanupListeners();
        if (!started) {
          if (released && pendingTouch && !scrolledVertically && handlers.tap && ev) {
            handlers.tap(ev);
          }
          return;
        }
        handle.removeAttribute("data-pointer-active");
        if (!nativeDrag && handle.hasPointerCapture && handle.hasPointerCapture(origin.pointerId)) {
          try {
            handle.releasePointerCapture(origin.pointerId);
          } catch (err) {
            // Ignore already released capture
          }
        }
        var last = samples[samples.length - 1];
        var first = samples[0];
        var age = released && ev ? ev.timeStamp - last.time : Infinity;
        var seconds = Math.max(0.008, (last.time - first.time) / 1000);
        var weight = Math.max(0, 1 - age / 100);
        if (handlers.end) {
          handlers.end(ev, {
            released: Boolean(released),
            vx: ((last.x - first.x) * weight) / seconds,
            vy: ((last.y - first.y) * weight) / seconds
          });
        }
      }

      function onPointerMove(ev) {
        if (ev.pointerId !== origin.pointerId) return;
        if (ev.pointerType === "mouse" && !(ev.buttons & 1)) {
          finish(ev, false);
          return;
        }
        if (!started) {
          var dx = Math.abs(ev.clientX - origin.clientX);
          var dy = Math.abs(ev.clientY - origin.clientY);
          if (dy >= 7 && dy >= dx) {
            scrolledVertically = true;
            finish(ev, false);
            return;
          }
          if (dx < 7 || dx <= dy) return;
          if (!begin()) {
            finish(ev, false);
            return;
          }
        }
        var point = { x: ev.clientX, y: ev.clientY, time: ev.timeStamp };
        samples.push(point);
        while (samples.length > 2 && point.time - samples[1].time >= 100) {
          samples.shift();
        }
        if (handlers.move) handlers.move(ev);
      }

      function onPointerUp(ev) {
        if (ev.pointerId !== origin.pointerId) return;
        finish(ev, true);
      }

      function onPointerCancel(ev) {
        if (ev.pointerId !== origin.pointerId) return;
        finish(ev, false);
      }

      function onLostCapture(ev) {
        if (ev.pointerId !== origin.pointerId) return;
        var path = ev.composedPath ? ev.composedPath() : [];
        if (path.length && path[0] !== handle) return;
        finish(ev, false);
      }

      function onInterrupt(ev) {
        finish(ev, false);
      }

      if (!pendingTouch && !begin()) {
        finish(event, false);
        return;
      }
      if (!nativeDrag && event.pointerType === "mouse") {
        event.preventDefault();
      }

      view.addEventListener("pointermove", onPointerMove, true);
      view.addEventListener("pointerup", onPointerUp, true);
      view.addEventListener("pointercancel", onPointerCancel, true);
      view.addEventListener("lostpointercapture", onLostCapture, true);
      view.addEventListener("contextmenu", onInterrupt, true);
      view.addEventListener("blur", onInterrupt, false);
      view.addEventListener("pagehide", onInterrupt, false);
      doc.addEventListener("visibilitychange", onInterrupt, true);
    }

    handle.addEventListener("pointerdown", onPointerDown);
    return function () {
      handle.removeEventListener("pointerdown", onPointerDown);
    };
  }

  // Leaf Tabs: spring-driven floating pill behind the active tab button
  function initLeafTabs(container, selector) {
    if (!container) return null;
    var tabSelector = selector || "button";
    var leaf = container.querySelector(".leaf-indicator");
    if (!leaf) {
      leaf = document.createElement("span");
      leaf.className = "leaf-indicator";
      leaf.setAttribute("aria-hidden", "true");
      container.insertBefore(leaf, container.firstChild);
    }

    var current = [0, 0, 0, 0];
    var initialized = false;

    var spring = springValue(current, function (v) {
      leaf.style.transform = "translate3d(" + v[0].toFixed(2) + "px, " + v[1].toFixed(2) + "px, 0)";
      leaf.style.width = Math.max(0, v[2]).toFixed(2) + "px";
      leaf.style.height = Math.max(0, v[3]).toFixed(2) + "px";
    });

    function getActiveTab() {
      return (
        container.querySelector(tabSelector + ".is-active") ||
        container.querySelector(tabSelector + '[aria-selected="true"]') ||
        container.querySelector(tabSelector + '[aria-pressed="true"]') ||
        container.querySelector(tabSelector)
      );
    }

    function measure(target) {
      if (!target) return null;
      return [target.offsetLeft, target.offsetTop, target.offsetWidth, target.offsetHeight];
    }

    function sync(immediate) {
      var target = getActiveTab();
      var rect = measure(target);
      if (!rect || rect[2] === 0) return;
      leaf.style.opacity = "1";
      if (!initialized || immediate) {
        initialized = true;
        spring.set(rect);
      } else {
        spring.to(rect);
      }
    }

    requestAnimationFrame(function () {
      sync(true);
    });

    if (typeof ResizeObserver !== "undefined") {
      var ro = new ResizeObserver(function () {
        sync(true);
      });
      ro.observe(container);
    } else {
      global.addEventListener("resize", function () {
        sync(true);
      });
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        sync(true);
      });
    }

    return {
      sync: sync
    };
  }

  // Odometer: rolling tabular digits with damped spring strips
  function createOdometer(el, initialText) {
    if (!el) {
      return {
        set: function () {}
      };
    }

    var currentText = "";
    var reels = [];

    function buildStructure(text) {
      for (var rIdx = 0; rIdx < reels.length; rIdx++) {
        reels[rIdx].spring.stop();
      }
      el.innerHTML = "";
      reels = [];
      el.classList.add("odo-root");
      el.setAttribute("aria-label", text);

      var visual = document.createElement("span");
      visual.className = "odo-visual";
      visual.setAttribute("aria-hidden", "true");

      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (ch >= "0" && ch <= "9") {
          var digit = parseInt(ch, 10);
          var reel = document.createElement("span");
          reel.className = "odo-reel";
          var strip = document.createElement("span");
          strip.className = "odo-strip";
          for (var d = 0; d <= 9; d++) {
            var cell = document.createElement("span");
            cell.className = "odo-digit";
            cell.textContent = String(d);
            strip.appendChild(cell);
          }
          reel.appendChild(strip);
          visual.appendChild(reel);

          var sp = springValue([digit], (function (targetStrip) {
            return function (v) {
              targetStrip.style.transform = "translate3d(0, " + (-v[0] * 10).toFixed(3) + "%, 0)";
            };
          })(strip));
          sp.set([digit]);
          reels.push({ spring: sp });
        } else {
          var sep = document.createElement("span");
          sep.className = "odo-static";
          sep.textContent = ch;
          visual.appendChild(sep);
        }
      }

      el.appendChild(visual);
      currentText = text;
    }

    function sameShape(a, b) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        var isDigitA = a.charAt(i) >= "0" && a.charAt(i) <= "9";
        var isDigitB = b.charAt(i) >= "0" && b.charAt(i) <= "9";
        if (isDigitA !== isDigitB) return false;
        if (!isDigitA && a.charAt(i) !== b.charAt(i)) return false;
      }
      return true;
    }

    function set(nextText, immediate) {
      var str = String(nextText);
      if (str === currentText) return;

      if (!currentText || !sameShape(currentText, str)) {
        buildStructure(str);
        return;
      }

      el.setAttribute("aria-label", str);
      var reelIndex = 0;
      for (var i = 0; i < str.length; i++) {
        var ch = str.charAt(i);
        if (ch >= "0" && ch <= "9") {
          var digit = parseInt(ch, 10);
          var r = reels[reelIndex++];
          if (r) {
            if (immediate || !motionEnabled()) {
              r.spring.set([digit]);
            } else {
              r.spring.to([digit]);
            }
          }
        }
      }
      currentText = str;
    }

    buildStructure(initialText != null ? String(initialText) : el.textContent.trim());

    return {
      set: set
    };
  }

  // Notch Slider: tactile detented horizontal range control with full keyboard support
  function initNotchSlider(options) {
    var track = options.track;
    var thumb = options.thumb;
    var fill = options.fill;
    if (!track || !thumb) return null;

    var min = options.min;
    var max = options.max;
    var step = options.step || 10;
    var notches = options.notches || [];
    var value = clamp(options.value || min, min, max);
    var onChange = options.onChange || function () {};
    var formatValueText = options.formatValueText || function (v) { return String(v); };

    function ratioFor(val) {
      return (val - min) / (max - min);
    }

    function snapValue(raw, useMagnet) {
      var clamped = clamp(raw, min, max);
      if (useMagnet) {
        for (var i = 0; i < notches.length; i++) {
          if (Math.abs(clamped - notches[i]) <= step * 0.45) {
            return notches[i];
          }
        }
      }
      var stepped = Math.round((clamped - min) / step) * step + min;
      return clamp(stepped, min, max);
    }

    var visualSpring = springValue([ratioFor(value)], function (v) {
      var pct = clamp(v[0], -0.02, 1.02) * 100;
      var fillPct = clamp(v[0], 0, 1) * 100;
      thumb.style.left = pct.toFixed(3) + "%";
      if (fill) {
        fill.style.transform = "scaleX(" + (fillPct / 100).toFixed(4) + ")";
      }
    });

    function commit(nextVal, animate, silent) {
      var snapped = clamp(nextVal, min, max);
      var changed = snapped !== value;
      value = snapped;
      thumb.setAttribute("aria-valuenow", String(value));
      thumb.setAttribute("aria-valuetext", formatValueText(value));
      var r = ratioFor(value);
      if (animate && motionEnabled()) {
        visualSpring.to([r]);
      } else {
        visualSpring.set([r]);
      }
      if (changed && !silent) {
        onChange(value);
      }
    }

    function valueFromClientX(clientX, useMagnet) {
      var rect = track.getBoundingClientRect();
      if (!rect.width) return value;
      var rawRatio = (clientX - rect.left) / rect.width;
      var rawVal = min + clamp(rawRatio, 0, 1) * (max - min);
      return snapValue(rawVal, useMagnet);
    }

    bindDrag(track, {
      horizontal: true,
      focusTarget: thumb,
      tap: function (ev) {
        var next = valueFromClientX(ev.clientX, true);
        vibrateOnTouch(ev);
        commit(next, true, false);
        try {
          thumb.focus({ preventScroll: true });
        } catch (err) {
          thumb.focus();
        }
      },
      start: function (ev) {
        track.setAttribute("data-dragging", "true");
        var next = valueFromClientX(ev.clientX, true);
        if (next !== value) {
          vibrateOnTouch(ev);
          commit(next, false, false);
        }
        return true;
      },
      move: function (ev) {
        var rect = track.getBoundingClientRect();
        if (!rect.width) return;
        var rawRatio = (ev.clientX - rect.left) / rect.width;
        var banded = rubberBand(rawRatio, 0, 1, 0.04);
        var next = valueFromClientX(ev.clientX, true);
        if (next !== value) {
          vibrateOnTouch(ev);
          value = next;
          thumb.setAttribute("aria-valuenow", String(value));
          thumb.setAttribute("aria-valuetext", formatValueText(value));
          onChange(value);
        }
        visualSpring.set([banded]);
      },
      end: function () {
        track.removeAttribute("data-dragging");
        visualSpring.to([ratioFor(value)]);
      }
    });

    thumb.addEventListener("keydown", function (e) {
      var delta = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = e.shiftKey ? step * 5 : step;
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = e.shiftKey ? -step * 5 : -step;
      else if (e.key === "PageUp") delta = step * 5;
      else if (e.key === "PageDown") delta = -step * 5;
      else if (e.key === "Home") {
        e.preventDefault();
        commit(min, true, false);
        return;
      } else if (e.key === "End") {
        e.preventDefault();
        commit(max, true, false);
        return;
      } else {
        return;
      }
      e.preventDefault();
      commit(value + delta, true, false);
    });

    commit(value, false, true);

    return {
      getValue: function () {
        return value;
      },
      setValue: function (next, animate, silent) {
        commit(next, animate !== false, Boolean(silent));
      }
    };
  }

  // Hold to Confirm: circular SVG progress ring with reduced-motion click fallback
  function initHoldToConfirm(button, options) {
    if (!button) return null;
    var duration = options.durationMs || 850;
    var onConfirm = options.onConfirm || function () {};
    var hintEl = options.hintEl || null;
    var ringCircle = button.querySelector(".hold-ring-progress");
    var circumference = 0;
    if (ringCircle) {
      var r = parseFloat(ringCircle.getAttribute("r")) || 11;
      circumference = 2 * Math.PI * r;
      ringCircle.style.strokeDasharray = circumference.toFixed(2);
      ringCircle.style.strokeDashoffset = circumference.toFixed(2);
    }

    var holding = false;
    var holdSource = null;
    var done = false;
    var startTime = 0;
    var raf = 0;
    var hintTimer = 0;

    function setProgress(p) {
      var clamped = clamp(p, 0, 1);
      button.style.setProperty("--hold-p", clamped.toFixed(4));
      if (ringCircle) {
        ringCircle.style.strokeDashoffset = (circumference * (1 - clamped)).toFixed(2);
      }
    }

    function showHint(text) {
      if (!hintEl) return;
      hintEl.textContent = text;
      hintEl.classList.add("is-visible");
      clearTimeout(hintTimer);
      hintTimer = setTimeout(function () {
        hintEl.classList.remove("is-visible");
      }, 2000);
    }

    function complete(event) {
      holding = false;
      holdSource = null;
      done = true;
      cancelAnimationFrame(raf);
      button.classList.remove("is-holding");
      button.classList.add("is-confirmed");
      button.setAttribute("aria-pressed", "true");
      setProgress(1);
      vibrateOnTouch(event);
      onConfirm();
    }

    function cancelHold(tooShort, expectedSource) {
      if (!holding || done) return;
      if (expectedSource && holdSource !== expectedSource) return;
      holding = false;
      holdSource = null;
      cancelAnimationFrame(raf);
      button.classList.remove("is-holding");
      setProgress(0);
      if (tooShort) {
        showHint("Tahan tombol sekitar 0,8 detik untuk menyimpan roll-up.");
      }
    }

    function startHold(event, source) {
      if (done || holding) return;
      if (!motionEnabled()) {
        complete(event);
        return;
      }
      holding = true;
      holdSource = source;
      startTime = performance.now();
      button.classList.add("is-holding");

      function tick(now) {
        if (!holding || done) return;
        var p = (now - startTime) / duration;
        setProgress(p);
        if (p >= 1) {
          complete(event);
          return;
        }
        raf = requestAnimationFrame(tick);
      }

      raf = requestAnimationFrame(tick);
    }

    button.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || !e.isPrimary) return;
      startHold(e, "pointer");
    });
    button.addEventListener("pointerup", function () {
      cancelHold(true, "pointer");
    });
    button.addEventListener("pointerleave", function () {
      cancelHold(false, "pointer");
    });
    button.addEventListener("pointercancel", function () {
      cancelHold(false, "pointer");
    });
    button.addEventListener("blur", function () {
      cancelHold(false);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) cancelHold(false);
    });

    button.addEventListener("keydown", function (e) {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        e.preventDefault();
        startHold(e, "keyboard");
      }
    });
    button.addEventListener("keyup", function (e) {
      if (e.key === " " || e.key === "Enter") {
        cancelHold(true, "keyboard");
      }
    });
    button.addEventListener("click", function (e) {
      if (!holding && !done && (!motionEnabled() || e.detail === 0)) {
        complete(e);
      }
    });

    return {
      reset: function () {
        holding = false;
        holdSource = null;
        done = false;
        cancelAnimationFrame(raf);
        clearTimeout(hintTimer);
        if (hintEl) hintEl.classList.remove("is-visible");
        button.classList.remove("is-holding", "is-confirmed");
        button.setAttribute("aria-pressed", "false");
        setProgress(0);
      },
      isDone: function () {
        return done;
      }
    };
  }

  // Swipe to Confirm: horizontal drag knob with spring return and keyboard Enter/Space confirmation
  function initSwipeToConfirm(root, options) {
    if (!root) return null;
    var knob = root.querySelector(".swipe-knob");
    if (!knob) return null;
    var onConfirm = options.onConfirm || function () {};
    var done = false;
    var dragging = false;
    var startClientX = 0;
    var startOffset = 0;

    function maxTravel() {
      return Math.max(0, root.clientWidth - knob.offsetWidth - 8);
    }

    var spring = springValue([0], function (v) {
      var travel = maxTravel();
      var x = v[0];
      var progress = travel > 0 ? clamp(x / travel, 0, 1) : 0;
      root.style.setProperty("--swipe-x", x.toFixed(2) + "px");
      root.style.setProperty("--swipe-p", progress.toFixed(4));
    });

    function complete(event) {
      if (done) return;
      done = true;
      root.classList.add("is-confirmed");
      knob.setAttribute("aria-pressed", "true");
      spring.to([maxTravel()]);
      vibrateOnTouch(event);
      onConfirm();
    }

    bindDrag(knob, {
      horizontal: true,
      start: function (ev) {
        if (done) return false;
        dragging = true;
        startClientX = ev.clientX;
        startOffset = spring.value[0];
        root.classList.add("is-dragging");
        return true;
      },
      move: function (ev) {
        if (!dragging || done) return;
        var travel = maxTravel();
        var raw = startOffset + (ev.clientX - startClientX);
        var banded = Math.max(0, rubberBand(raw, 0, travel, 4));
        spring.set([banded]);
      },
      end: function (ev, meta) {
        if (!dragging) return;
        dragging = false;
        root.classList.remove("is-dragging");
        if (done) return;
        var travel = maxTravel();
        var progress = travel > 0 ? spring.value[0] / travel : 0;
        if (meta.released && (progress >= 0.72 || (progress >= 0.45 && meta.vx > 320))) {
          complete(ev);
        } else {
          spring.to([0], [meta.vx * 0.2]);
        }
      }
    });

    knob.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!done) complete(e);
      }
    });

    if (typeof ResizeObserver !== "undefined") {
      var ro = new ResizeObserver(function () {
        if (done) {
          spring.set([maxTravel()]);
        }
      });
      ro.observe(root);
    }

    return {
      reset: function () {
        done = false;
        dragging = false;
        root.classList.remove("is-confirmed", "is-dragging");
        knob.setAttribute("aria-pressed", "false");
        spring.to([0]);
      },
      isDone: function () {
        return done;
      }
    };
  }

  // Scrub Wave: hover/drag/click/arrow across interactive bars
  function initScrubWave(container, options) {
    if (!container) return null;
    var bars = Array.prototype.slice.call(container.querySelectorAll(".scrub-bar-btn"));
    if (!bars.length) return null;
    var onSelect = options.onSelect || function () {};
    var activeIndex = typeof options.initialIndex === "number" ? options.initialIndex : bars.length - 1;

    function select(idx, focusBtn) {
      var clamped = clamp(idx, 0, bars.length - 1);
      activeIndex = clamped;
      for (var i = 0; i < bars.length; i++) {
        var isCurrent = i === clamped;
        bars[i].classList.toggle("is-active", isCurrent);
        bars[i].setAttribute("aria-pressed", isCurrent ? "true" : "false");
      }
      if (focusBtn) {
        bars[clamped].focus();
      }
      onSelect(clamped);
    }

    function indexFromClientX(clientX) {
      var rect = container.getBoundingClientRect();
      if (!rect.width) return activeIndex;
      var ratio = clamp((clientX - rect.left) / rect.width, 0, 0.9999);
      return Math.floor(ratio * bars.length);
    }

    bindDrag(container, {
      horizontal: true,
      focusTarget: bars[activeIndex] || container,
      tap: function (ev) {
        var idx = indexFromClientX(ev.clientX);
        vibrateOnTouch(ev);
        select(idx, false);
      },
      start: function (ev) {
        var idx = indexFromClientX(ev.clientX);
        if (idx !== activeIndex) {
          vibrateOnTouch(ev);
          select(idx, false);
        }
        return true;
      },
      move: function (ev) {
        var idx = indexFromClientX(ev.clientX);
        if (idx !== activeIndex) {
          vibrateOnTouch(ev);
          select(idx, false);
        }
      }
    });

    bars.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        select(idx, false);
      });
      btn.addEventListener("pointerenter", function (ev) {
        if (ev.pointerType === "mouse" && idx !== activeIndex) {
          select(idx, false);
        }
      });
      btn.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          select((idx + 1) % bars.length, true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          select((idx - 1 + bars.length) % bars.length, true);
        } else if (e.key === "Home") {
          e.preventDefault();
          select(0, true);
        } else if (e.key === "End") {
          e.preventDefault();
          select(bars.length - 1, true);
        }
      });
    });

    select(activeIndex, false);

    return {
      select: select,
      getIndex: function () {
        return activeIndex;
      }
    };
  }

  // Code Shake: brief horizontal spring shake for validation errors
  function triggerCodeShake(el) {
    if (!el || !motionEnabled()) return;
    el.classList.remove("is-shaking");
    void el.offsetWidth;
    el.classList.add("is-shaking");
    clearTimeout(el._shakeTimer);
    el._shakeTimer = setTimeout(function () {
      el.classList.remove("is-shaking");
    }, 440);
  }

  // Paper Plane launch animation on form submit
  function triggerPaperPlane(button) {
    if (!button || !motionEnabled()) return;
    button.classList.remove("is-launched");
    void button.offsetWidth;
    button.classList.add("is-launched");
    clearTimeout(button._launchTimer);
    button._launchTimer = setTimeout(function () {
      button.classList.remove("is-launched");
    }, 1500);
  }

  // Download Ring animation for simulated export button
  function triggerDownloadRing(button, onComplete) {
    if (!button || button.classList.contains("is-downloading")) return;
    var ring = button.querySelector(".dl-ring-progress");
    var circumference = 0;
    if (ring) {
      var r = parseFloat(ring.getAttribute("r")) || 9;
      circumference = 2 * Math.PI * r;
      ring.style.strokeDasharray = circumference.toFixed(2);
      ring.style.strokeDashoffset = circumference.toFixed(2);
    }

    if (!motionEnabled()) {
      button.classList.add("is-done");
      if (onComplete) onComplete();
      return;
    }

    button.classList.remove("is-done");
    button.classList.add("is-downloading");
    var start = performance.now();
    var duration = 680;

    function tick(now) {
      var p = clamp((now - start) / duration, 0, 1);
      if (ring) {
        ring.style.strokeDashoffset = (circumference * (1 - p)).toFixed(2);
      }
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        button.classList.remove("is-downloading");
        button.classList.add("is-done");
        if (onComplete) onComplete();
      }
    }

    requestAnimationFrame(tick);
  }

  global.UIMoments = {
    prefersReducedMotion: prefersReducedMotion,
    motionEnabled: motionEnabled,
    clamp: clamp,
    rubberBand: rubberBand,
    springValue: springValue,
    vibrateOnTouch: vibrateOnTouch,
    bindDrag: bindDrag,
    initLeafTabs: initLeafTabs,
    createOdometer: createOdometer,
    initNotchSlider: initNotchSlider,
    initHoldToConfirm: initHoldToConfirm,
    initSwipeToConfirm: initSwipeToConfirm,
    initScrubWave: initScrubWave,
    triggerCodeShake: triggerCodeShake,
    triggerPaperPlane: triggerPaperPlane,
    triggerDownloadRing: triggerDownloadRing
  };
})(window);
