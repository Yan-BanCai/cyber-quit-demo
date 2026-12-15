"use strict";

(() => {
  const surface = document.querySelector("#surface");
  const documentScene = document.querySelector("#scene");
  const hint = document.querySelector("#hint");
  const summary = document.querySelector("#summary");
  const status = document.querySelector("#status");
  const ctx = surface.getContext("2d");
  const backdrop = document.createElement("canvas");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const { paper, filter, packSlots, clamp, mix, ease } = ART;
  const passiveRate = paper / 420;
  const fullChargeAt = 2.6;
  const maxAsh = 35;
  const packStock = new Set();

  let layout;
  let last = performance.now();
  let elapsed = 0;
  let model;
  let pointer;
  let smoke = [];
  let flakes = [];
  let ashFragments = [];
  let plumes = [];
  let ribbon = [];
  let ribbonDebt = 0;
  let idleHint;
  let learnedBreath = false;
  let keyHeld = false;

  function setCaption(node, text = "") {
    if (text && node.textContent !== text) node.textContent = text;
    node.classList.toggle("visible", Boolean(text));
    if (!text && node === summary) node.textContent = "";
  }

  function setStage(stage) {
    model.stage = stage;
    documentScene.dataset.stage = stage;
    updateHint();
  }

  function updateHint() {
    if (!layout || !model) return;
    let text = "";
    let y = layout.home.y + 75;
    switch (model.stage) {
      case "closed":
        if (idleHint) text = "轻触烟盒";
        y = layout.pack.y + 108;
        break;
      case "open":
        text = "向上抽出香烟";
        y = layout.pack.y + 106;
        break;
      case "match":
        text = "向烟头划动火柴";
        y = layout.match.y + 48;
        break;
      case "burning":
        if (!learnedBreath && !model.pressing) text = "按住吸气，松开呼气";
        break;
      case "tray":
        if (!pointer) text = model.parked ? "在缸内轻轻擦灭" : "拿起烟蒂，在缸内轻轻擦灭";
        y = layout.tray.y + 68;
        break;
      default:
        break;
    }
    hint.style.top = (y * layout.scale) + "px";
    setCaption(hint, text);
    if (text) status.textContent = text;
  }

  function resize() {
    if (pointer || keyHeld) cancelInput();
    const rect = surface.getBoundingClientRect();
    const scale = Math.min(rect.width / 390, rect.height / 680, 1.55);
    if (!scale) return;
    const w = rect.width / scale;
    const h = rect.height / scale;
    const baseY = h * .46;
    const home = { x: w / 2 + 109, y: baseY, angle: -.105 };
    const tip = pointAt(home, -paper - filter);
    const next = {
      scale, w, h, ratio: Math.min(devicePixelRatio || 1, 2.5), home,
      pack: { x: w / 2 - 4, y: h * .50, angle: -.13 },
      match: { x: tip.x + 8, y: tip.y + 54 },
      tray: { x: w / 2, y: Math.min(h * .71, h - 103) },
    };
    const previous = layout;
    layout = next;
    surface.width = Math.round(rect.width * next.ratio);
    surface.height = Math.round(rect.height * next.ratio);
    backdrop.width = surface.width;
    backdrop.height = surface.height;
    const backgroundContext = backdrop.getContext("2d");
    backgroundContext.scale(next.ratio * scale, next.ratio * scale);
    ART.background(backgroundContext, w, h);
    if (model && previous) {
      model.pose = model.parked ? restingPose() : { ...home };
      model.matchPose = { ...layout.match };
      smoke = [];
      flakes = [];
      ashFragments = [];
      plumes = [];
      ribbon = [];
      model.spentMatch = undefined;
    }
    updateHint();
    summary.style.top = ((next.tray.y + 81) * scale) + "px";
    render();
  }

  function reset() {
    pointer = undefined;
    keyHeld = false;
    smoke = [];
    flakes = [];
    ashFragments = [];
    plumes = [];
    ribbon = [];
    ribbonDebt = 0;
    if (!packStock.size) packSlots.forEach(({ id }) => packStock.add(id));
    idleHint = !learnedBreath;
    model = {
      stage: "closed", opened: 0, extracted: 0, trayOpacity: 0, fuel: paper,
      ash: 0, heat: 0, charge: 0, started: false, pressing: false,
      rubbing: 0, rubbedBack: false, parked: false, ready: false,
      pose: { ...layout.home }, matchPose: { ...layout.match },
      ashSeed: Math.floor(Math.random() * 951), nextAshChip: ashChipInterval(), marks: [],
    };
    setCaption(summary);
    setStage("closed");
  }

  function pointAt(pose, x, y = 0) {
    const cosine = Math.cos(pose.angle);
    const sine = Math.sin(pose.angle);
    return { x: pose.x + x * cosine - y * sine, y: pose.y + x * sine + y * cosine };
  }

  function tipAt(pose = model.pose) {
    return pointAt(pose, -filter - model.fuel);
  }

  function contactAt(pose) {
    return pointAt(pose, -filter - model.fuel - model.ash * .8);
  }

  function localPoint(pose, point) {
    const dx = point.x - pose.x;
    const dy = point.y - pose.y;
    return {
      x: dx * Math.cos(pose.angle) + dy * Math.sin(pose.angle),
      y: -dx * Math.sin(pose.angle) + dy * Math.cos(pose.angle),
    };
  }

  function approach(value, goal, dt, strength) {
    if (motion.matches) return goal;
    const next = mix(value, goal, 1 - Math.exp(-dt * strength));
    return Math.abs(next - goal) < .015 ? goal : next;
  }

  function packContains(point) {
    const { x, y } = localPoint(layout.pack, point);
    return x > -61 && x < 68 && y > -146 && y < 84;
  }

  function chooseSlot(point) {
    const { x, y } = point ? localPoint(layout.pack, point) : { x: 0, y: -70 };
    let best;
    let closest = Infinity;
    for (const slot of packSlots) {
      if (!packStock.has(slot.id)) continue;
      const distance = Math.hypot(x - slot.x, y - slot.y);
      if (distance < closest) {
        closest = distance;
        best = slot;
      }
    }
    model.selected = best;
  }

  function extractCigarette() {
    if (!model.selected) chooseSlot();
    packStock.delete(model.selected.id);
    setStage("match");
  }

  function cigaretteContains(point) {
    const { x, y } = localPoint(model.pose, point);
    return x > -filter - model.fuel - model.ash - 20 && x < 23 && Math.abs(y) < 24;
  }

  function insideBowl(point) {
    const dx = (point.x - layout.tray.x) / 72;
    const dy = (point.y - layout.tray.y) / 32;
    return dx * dx + dy * dy <= 1;
  }

  function restingPose() {
    const length = filter + model.fuel + model.ash;
    return { x: layout.tray.x + length * .53, y: layout.tray.y + (model.ready ? 18 : 8), angle: .13 };
  }

  function beginBurn() {
    model.started = true;
    model.ignitedAt = elapsed;
    model.heat = .78;
    model.ash = .35;
    if (model.matchLit) model.spentMatch = { ...model.matchPose, at: elapsed };
    model.matchLit = false;
    model.pose = { ...layout.home };
    vibrate(12);
    setStage("burning");
  }

  function vibrate(duration) {
    if (!motion.matches && typeof navigator.vibrate === "function") navigator.vibrate(duration);
  }

  function startBreath() {
    if (model.stage !== "burning") return;
    model.pressing = true;
    model.held = 0;
    model.charge = 0;
    updateHint();
  }

  function releaseBreath(showPlume) {
    if (!model.pressing) return;
    const held = model.held;
    model.pressing = false;
    model.held = 0;
    if (showPlume && held >= .09) {
      const tip = tipAt();
      const direction = model.pose.x >= tip.x ? -1 : 1;
      plumes.push({ volume: held * 24, credit: 0, y: model.pose.y + 12, direction });
      learnedBreath = true;
      vibrate(10);
    }
    updateHint();
  }

  function enterTray() {
    releaseBreath(false);
    setStage("tray");
  }

  function finish() {
    releaseBreath(false);
    model.ready = true;
    model.parked = true;
    model.heat = 0;
    model.closedAt = elapsed;
    plumes = [];
    model.pose = restingPose();
    const seconds = Math.max(1, Math.round((model.stoppedAt ?? elapsed) - model.ignitedAt));
    const minutes = Math.floor(seconds / 60);
    const extraSeconds = seconds % 60;
    model.duration = "停留 " + (minutes ? minutes + " 分" : "")
      + (extraSeconds ? (minutes ? " " : "") + extraSeconds + " 秒" : "");
    vibrate(14);
    status.textContent = "烟蒂已放入烟灰缸";
    setStage("finished");
  }

  function advanceBurn(dt) {
    if (!model.started || model.ready || model.stage === "finished") return;
    if (model.pressing) model.held += dt;
    const previousFuel = model.fuel;
    if (previousFuel > 0) {
      const charge = model.pressing ? ease(clamp(model.held / fullChargeAt)) : 0;
      model.charge = charge;
      const rate = passiveRate * (1 + charge * 1.15 + charge ** 2 * 1.85);
      model.fuel = Math.max(0, model.fuel - rate * dt);
      advanceAsh(rate, Math.min(dt, previousFuel / rate), dt < .2);
      const heatGoal = model.pressing ? .36 + charge * .64 : .18;
      model.heat = mix(model.heat, heatGoal, 1 - Math.exp(-dt * (model.pressing ? 12 : 3.5)));
      if (!model.fuel) {
        model.stoppedAt = elapsed - dt + previousFuel / rate;
        model.heat *= Math.exp(-(elapsed - model.stoppedAt) * .59);
        model.charge = 0;
        if (model.stage !== "tray") setStage("tray");
      }
    } else {
      model.heat *= Math.exp(-dt * .59);
    }
  }

  function ashChipInterval() {
    return 3.7 + Math.random() * 5.1;
  }

  function advanceAsh(rate, duration, animate) {
    let remaining = duration;
    while (remaining > .0001) {
      const untilBreak = Math.max(0, (maxAsh - model.ash) / rate);
      const step = Math.min(remaining, untilBreak, model.nextAshChip);
      model.ash = Math.min(maxAsh, model.ash + rate * step);
      remaining -= step;
      model.nextAshChip -= step;
      if (untilBreak <= step) {
        detachAsh(model.ash - (.42 + Math.random() * .85), "break", animate);
      }
      if (model.nextAshChip <= 0) {
        model.nextAshChip = ashChipInterval();
        if (model.ash >= 4.5) detachAsh(.28 + Math.random() * 1.03, "chip", animate);
      }
    }
  }

  function detachAsh(amount, kind, animate) {
    const oldLength = model.ash;
    const length = Math.min(oldLength, Math.max(0, amount));
    if (length <= 0) return;
    const seed = model.ashSeed;
    model.ash -= length;
    if (kind !== "chip") model.ashSeed = Math.floor(Math.random() * 951);
    if (!animate || motion.matches) return;
    const pose = visualPose();
    const edge = -filter - model.fuel;
    const origin = pointAt(pose, edge - oldLength + length * .48);
    const flick = kind === "flick";
    if (length > 3.3) {
      ashFragments.push({
        x: origin.x, y: origin.y, length, seed, angle: pose.angle,
        dx: flick ? -17 - Math.random() * 14 : -3 + Math.random() * 8,
        dy: flick ? 43 + Math.random() * 26 : 10 + Math.random() * 19,
        spin: (Math.random() < .5 ? 1 : -1) * (1.8 + Math.random() * 2.4),
        age: 0, life: .76 + Math.random() * .22,
      });
    }
    shedAsh(origin, kind === "chip" ? 2 + Math.floor(Math.random() * 3) : 6, flick ? 30 : 0);
  }

  function flickAsh() {
    if (model.stage !== "burning" || model.flick) return;
    model.flick = { at: elapsed, detached: false };
    vibrate(9);
  }

  function advanceFlick() {
    const flick = model.flick;
    if (!flick) return;
    const age = elapsed - flick.at;
    if (age >= .065 && !flick.detached) {
      flick.detached = true;
      const residual = Math.min(model.ash * .58, .55 + Math.random() * 2.9);
      if (model.ash > .55) detachAsh(model.ash - residual, "flick", age < .22);
    }
    if (age >= .29) model.flick = undefined;
  }

  function shedAsh(origin, count, kick = 0) {
    for (let index = 0; index < count; index++) {
      flakes.push({
        x: origin.x + (Math.random() - .5) * 8, y: origin.y + (Math.random() - .5) * 6,
        dx: -9 + Math.random() * 18 - kick * .35, dy: 2 + Math.random() * 17 + kick,
        age: 0, size: .45 + Math.random() * 1.42,
      });
    }
  }

  function addPuff(plume, mass) {
    const random = Math.random;
    const { y, direction } = plume;
    const origin = direction < 0 ? layout.w + 5 : -5;
    smoke.push({
      x: origin + (random() - .5) * 14, y: y + (random() - .5) * 14,
      dx: direction * (layout.w * .27 + 245 + random() * 95),
      dive: 37 + random() * 43, rise: 28 + random() * 54,
      drift: (random() - .48) * 37, size: 22 + random() * 22, growth: 24 + random() * 37,
      opacity: (.17 + random() * .13) * mass, life: 1.9 + random() * 1.15,
      rotation: random() * 6.28, twist: random() - .5, age: 0,
      sprite: ART.mist[Math.floor(random() * ART.mist.length)],
    });
  }

  function advanceParticles(dt) {
    if (dt > .5) {
      smoke = [];
      flakes = [];
      ashFragments = [];
      plumes = [];
      ribbon = [];
      return;
    }
    for (const thread of ribbon) thread.age += dt;
    ribbon = ribbon.filter((thread) => thread.age < 4.7);
    if (model.started && !model.ready && (model.fuel > 0 || model.heat > .055)) {
      const tip = tipAt(visualPose());
      ribbonDebt += dt * 30;
      while (ribbonDebt >= 1) {
        ribbon.unshift({
          x: tip.x - 1, y: tip.y - 5, age: (ribbonDebt - 1) / 30,
          strength: model.pressing ? .56 : model.fuel > 0 ? 1 : model.heat * 2,
        });
        ribbonDebt -= 1;
      }
    }
    for (const plume of plumes) {
      plume.credit += dt * 55;
      while (plume.credit >= 1 && plume.volume > 0) {
        const mass = Math.min(1, plume.volume);
        addPuff(plume, mass);
        plume.volume -= mass;
        plume.credit -= 1;
      }
    }
    plumes = plumes.filter((plume) => plume.volume > 0);
    for (const puff of smoke) puff.age += dt;
    smoke = smoke.filter((puff) => puff.age < puff.life);
    for (const flake of flakes) {
      flake.age += dt;
      flake.dy += dt * 146;
      flake.x += flake.dx * dt;
      flake.y += flake.dy * dt;
    }
    flakes = flakes.filter((flake) => flake.age < .6);
    for (const fragment of ashFragments) {
      fragment.age += dt;
      fragment.dy += dt * 251;
      fragment.x += fragment.dx * dt;
      fragment.y += fragment.dy * dt;
      fragment.angle += fragment.spin * dt;
    }
    ashFragments = ashFragments.filter((fragment) => fragment.age < fragment.life);
  }

  function advance(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = Math.max(last, now);
    if (!model || !dt) return;
    elapsed += dt;
    advanceBurn(dt);
    advanceFlick();
    const hasTray = model.stage === "tray" || model.stage === "finished"
      || pointer?.kind === "drag";
    model.trayOpacity = approach(model.trayOpacity, hasTray ? 1 : 0, dt, 9);
    model.opened = approach(model.opened, model.stage === "closed" ? 0 : 1, dt, 13);
    const desiredExtraction = model.stage === "open" ? (pointer?.extraction || 0) : 1;
    model.extracted = approach(model.extracted, model.stage === "closed" ? 0 : desiredExtraction, dt, 17);
    if (pointer?.kind === "drag") {
      const goal = dragPose(pointer);
      model.pose = {
        x: approach(model.pose.x, goal.x, dt, 28),
        y: approach(model.pose.y, goal.y, dt, 28),
        angle: goal.angle,
      };
    } else if (model.started) {
      const goal = model.parked ? restingPose() : layout.home;
      model.pose = {
        x: approach(model.pose.x, goal.x, dt, 20),
        y: approach(model.pose.y, goal.y, dt, 20),
        angle: approach(model.pose.angle, goal.angle, dt, 20),
      };
    }
    if (model.stage === "match" && pointer?.kind !== "match") {
      model.matchPose.x = approach(model.matchPose.x, layout.match.x, dt, 19);
      model.matchPose.y = approach(model.matchPose.y, layout.match.y, dt, 19);
    }
    if (model.stage === "finished") {
      const secondsSinceClose = elapsed - model.closedAt;
      if (secondsSinceClose > 4.1) {
        reset();
        return;
      }
      setCaption(summary, secondsSinceClose > .48 && secondsSinceClose < 3.43 ? model.duration : "");
    }
    advanceParticles(dt);
  }

  function drawSmoke() {
    for (const puff of smoke) {
      const age = puff.age;
      const size = puff.size + age * puff.growth;
      const spread = Math.max(0, age - .24);
      const x = puff.x + puff.dx * (1 - Math.exp(-age * 1.68)) / 1.68 + puff.drift * spread;
      const y = puff.y + puff.dive * (1 - Math.exp(-age * 5)) / 5
        - puff.rise * spread ** 1.18 + Math.sin(puff.rotation + age * 3) * spread * 8;
      const fadeIn = clamp(age * 10);
      const fadeOut = (1 - age / puff.life) ** 1.45;
      ctx.save();
      ctx.globalAlpha = puff.opacity * fadeIn * fadeOut;
      ctx.translate(x, y);
      ctx.rotate(puff.rotation * Math.min(1, age * .88) + puff.twist * age);
      ctx.drawImage(puff.sprite, -size / 2, -size / 2, size, size * .91);
      ctx.restore();
    }
  }

  function drawRibbon() {
    let start = 0;
    for (let i = 1; i < ribbon.length; i++) {
      const previous = ribbon[i - 1];
      const current = ribbon[i];
      if (Math.hypot(current.x - previous.x, current.y - previous.y) < 12) continue;
      drawRibbonSection(ribbon.slice(start, i));
      start = i;
    }
    drawRibbonSection(ribbon.slice(start));
  }

  function drawRibbonSection(section) {
    if (section.length < 2) return;
    const travel = motion.matches ? .31 : 1;
    const points = section.map(({ x, y, age, strength }) => {
      const amplitude = 2 + 6.1 * age;
      const drift = Math.sin(age * 1.84 - elapsed * .78) * amplitude
        + Math.sin(age * 3.3 - elapsed * .56 + 1.8) * 3.7;
      return {
        x: x + drift * travel * clamp(age * 1.42) - age * 2,
        y: y - age * (21 + 1.85 * age),
        width: (.89 + age * 1.23) * (.63 + strength * .37),
      };
    });
    const base = points[0];
    const top = points[points.length - 1];
    const tint = ctx.createLinearGradient(base.x, base.y, top.x, top.y - .1);
    tint.addColorStop(0, "#d0c9b686");
    tint.addColorStop(.31, "#c1c2bd67");
    tint.addColorStop(.68, "#bbbdb54b");
    tint.addColorStop(1, "#bcbdb400");
    ctx.save();
    ctx.fillStyle = tint;
    for (const [scale, offset, alpha] of [[2.2, -.18, .19], [1.25, .22, .44], [.54, -.25, .52], [.27, .57, .34]]) {
      ctx.globalAlpha = alpha * section[0].strength * (1 - section[0].age / 4.7);
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const { x, y, width } = points[i];
        const curve = width * (offset + .15 * Math.sin(i * .087 + elapsed * .55));
        if (i === 0) ctx.moveTo(x + curve - width * scale, y);
        else ctx.lineTo(x + curve - width * scale, y);
      }
      for (let i = points.length - 1; i >= 0; i--) {
        const { x, y, width } = points[i];
        const curve = width * (offset + .15 * Math.sin(i * .087 + elapsed * .55));
        ctx.lineTo(x + curve + width * scale, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPreparation() {
    const { pack, home } = layout;
    const progress = model.extracted;
    const packOpacity = 1 - clamp((progress - .14) / .77);
    const picked = progress > .055 ? model.selected?.id : undefined;
    if (packOpacity > .001) ART.pack(ctx, pack.x, pack.y, pack.angle, model.opened, packOpacity, packStock, picked);
    if (model.stage === "closed") return;
    if ((model.stage === "open" || progress < .999) && progress > .055 && model.selected) {
      const slot = model.selected;
      const start = pointAt(pack, slot.x, slot.y);
      const pose = {
        x: mix(start.x, home.x, clamp((progress - .19) / .81)),
        y: mix(start.y - Math.sin(progress * Math.PI) * 92, home.y, clamp((progress - .24) / .76)),
        angle: mix(-Math.PI / 2 + pack.angle, home.angle, ease(clamp((progress - .34) / .66))),
      };
      ctx.save();
      if (progress < .52) {
        const clip = clamp(progress / .52);
        ctx.translate(pack.x, pack.y);
        ctx.rotate(pack.angle);
        ctx.beginPath();
        ctx.rect(-layout.w * 2, -layout.h, layout.w * 4, layout.h + slot.y + clip ** 4 * 230);
        ctx.clip();
        ctx.rotate(-pack.angle);
        ctx.translate(-pack.x, -pack.y);
      }
      ART.cigarette(ctx, pose, { shadow: progress > .4 });
      ctx.restore();
    } else if (model.stage === "match") {
      ART.cigarette(ctx, home, {});
    }
    if (model.stage === "match") {
      ART.match(ctx, model.matchPose.x, model.matchPose.y, -.27, model.matchLit ? 1 : 0, elapsed, ease((progress - .68) / .32));
    }
  }

  function visualPose() {
    const jitter = model.pressing && !motion.matches ? model.charge * .45 : 0;
    const flick = model.flick && !motion.matches ? clamp((elapsed - model.flick.at) / .29) : 0;
    const snap = Math.sin(flick * Math.PI * 2) * (1 - flick);
    return {
      x: model.pose.x + jitter * Math.sin(elapsed * 87) * Math.cos(elapsed * 31),
      y: model.pose.y + jitter * Math.sin(elapsed * 74) + snap * 1.7,
      angle: model.pose.angle - snap * .069,
    };
  }

  function render() {
    if (!layout || !model) return;
    ctx.resetTransform();
    ctx.drawImage(backdrop, 0, 0);
    const scale = layout.ratio * layout.scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (!model.started) {
      drawPreparation();
      return;
    }
    if (model.trayOpacity > .001) {
      const yOffset = (1 - model.trayOpacity) * 14;
      const highlight = model.ready ? 0 : (pointer?.inBowl ? .88 : .25);
      ART.tray(ctx, layout.tray.x, layout.tray.y + yOffset, model.trayOpacity, highlight, model.marks);
    }
    if (model.spentMatch) {
      const match = model.spentMatch;
      const age = elapsed - match.at;
      const settle = ease((age - .16) / 1.65);
      const opacity = 1 - ease((age - 1.68) / 1.24);
      if (opacity > 0) ART.match(ctx, match.x - settle * 4, match.y + settle * 32, -.27 + settle * .38,
        (1 - clamp(age / 1.52)) ** 1.42, elapsed, opacity, true);
    }
    ART.cigarette(ctx, visualPose(), {
      fuel: model.fuel, ash: model.ash, ashSeed: model.ashSeed, heat: model.heat,
      started: true, time: elapsed, shadow: !model.parked,
    });
    for (const fragment of ashFragments) ART.ashFragment(ctx, fragment);
    for (const flake of flakes) {
      ctx.fillStyle = "rgba(159,151,139," + (1 - flake.age / .6) * .78 + ")";
      ctx.fillRect(flake.x, flake.y, flake.size, flake.size * .7);
    }
    drawRibbon();
    drawSmoke();
  }

  function frame(now) {
    advance(now);
    if (!document.hidden) render();
    requestAnimationFrame(frame);
  }

  function coordinates(event) {
    const rect = surface.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / layout.scale, y: (event.clientY - rect.top) / layout.scale };
  }

  function beginDragInput(event, kind, point) {
    surface.setPointerCapture(event.pointerId);
    pointer = {
      id: event.pointerId, type: event.pointerType, kind, start: point, last: point,
      offset: { x: model.pose.x - point.x, y: model.pose.y - point.y },
    };
  }

  function onDown(event) {
    if (pointer || keyHeld || event.button !== 0) return;
    advance(performance.now());
    const point = coordinates(event);
    switch (model.stage) {
      case "closed":
        if (packContains(point)) {
          beginDragInput(event, "open", point);
          chooseSlot();
          setStage("open");
          vibrate(8);
        }
        break;
      case "open":
        if (packContains(point)) {
          chooseSlot(point);
          beginDragInput(event, "extract", point);
        }
        break;
      case "match":
        if (Math.abs(point.x - layout.match.x - 19) < 58 && Math.abs(point.y - layout.match.y) < 29) {
          beginDragInput(event, "match", point);
          pointer.offset = { x: model.matchPose.x - point.x, y: model.matchPose.y - point.y };
        }
        break;
      case "burning":
        beginDragInput(event, "breath", point);
        pointer.onCigarette = cigaretteContains(point);
        startBreath();
        break;
      case "tray":
        if (cigaretteContains(point)) {
          beginDragInput(event, "drag", point);
          pickUp(point, false);
          updateHint();
        }
        break;
      default:
        break;
    }
  }

  function handleMatch(point) {
    const x = point.x + pointer.offset.x;
    const y = point.y + pointer.offset.y;
    model.matchPose = { x, y };
    if (!model.matchLit && Math.hypot(x - layout.match.x, y - layout.match.y) > 13) {
      model.matchLit = true;
      vibrate(7);
    }
    const tip = pointAt(layout.home, -paper - filter);
    if (model.matchLit && Math.hypot(tip.x - x, tip.y - (y - 12)) < 24) {
      pointer.kind = "ignited";
      beginBurn();
    }
  }

  function pickUp(point, early) {
    pointer.kind = "drag";
    pointer.early = early;
    pointer.grip = localPoint(model.pose, pointer.start);
    pointer.grip.y = clamp(pointer.grip.y, -10, 10);
    pointer.anchor = point;
    pointer.pickedAt = elapsed;
    pointer.pickedAngle = model.pose.angle;
    pointer.pressDepth = 0;
  }

  function dragPose(drag) {
    const turn = motion.matches ? 1 : ease((elapsed - drag.pickedAt) / .68);
    const angle = mix(drag.pickedAngle, -1.49, turn);
    const localGrip = pointAt({ x: 0, y: 0, angle }, drag.grip.x + drag.pressDepth, drag.grip.y);
    return { x: drag.anchor.x - localGrip.x, y: drag.anchor.y - localGrip.y, angle };
  }

  function leaveMark(from, to, distance) {
    const material = model.ash + model.fuel;
    if (material <= .1) return;
    const worn = Math.min(material, distance * .54);
    const ashWorn = Math.min(model.ash, worn);
    model.ash -= ashWorn;
    model.fuel = Math.max(0, model.fuel - (worn - ashWorn));
    pointer.pressDepth += worn;
    const { x, y } = layout.tray;
    model.marks.push({
      x1: from.x - x, y1: from.y - y, x2: to.x - x, y2: to.y - y,
      strength: clamp(.24 + worn * .13 + model.heat * .26),
      seed: elapsed * 41,
    });
    if (model.marks.length > 160) model.marks.shift();
    if (!motion.matches && worn > 1.7) shedAsh(to, 2);
  }

  function rubInTray(point) {
    const contact = contactAt(dragPose(pointer));
    const inBowl = insideBowl(contact);
    if (inBowl && pointer.lastContact) {
      const dx = point.x - pointer.last.x;
      const dy = point.y - pointer.last.y;
      if (Math.abs(dx) > .5 && Math.abs(dx) >= Math.abs(dy) * .8) {
        const direction = Math.sign(dx);
        if (pointer.direction && pointer.direction !== direction && pointer.stroke > 7) model.rubbedBack = true;
        pointer.stroke = pointer.direction === direction ? (pointer.stroke || 0) + Math.abs(dx) : Math.abs(dx);
        pointer.direction = direction;
        model.rubbing += Math.abs(dx);
        model.heat *= .94 ** Math.abs(dx);
        leaveMark(pointer.lastContact, contact, Math.abs(dx));
        if (!model.ready && model.rubbing >= 29 && model.rubbedBack) {
          model.ready = true;
          model.stoppedAt ??= elapsed;
          model.heat = 0;
          vibrate(13);
        }
      }
    } else if (!inBowl) {
      pointer.direction = 0;
      pointer.stroke = 0;
    }
    pointer.lastContact = inBowl ? contact : undefined;
    pointer.inBowl = inBowl;
    if (inBowl && model.stage === "burning") enterTray();
  }

  function onMove(event) {
    if (pointer?.id !== event.pointerId) return;
    advance(performance.now());
    const point = coordinates(event);
    if (pointer.kind === "open" || pointer.kind === "extract") {
      const rise = pointer.start.y - point.y;
      if (rise > 5) {
        pointer.kind = "extract";
        pointer.extraction = clamp(rise / 75);
      }
      if (rise >= 70) {
        pointer.kind = "extracted";
        extractCigarette();
      }
    } else if (pointer.kind === "match") {
      handleMatch(point);
    } else if (pointer.kind === "ignited" && model.spentMatch) {
      model.spentMatch.x = point.x + pointer.offset.x;
      model.spentMatch.y = point.y + pointer.offset.y;
    } else if (pointer.kind === "breath" && pointer.onCigarette) {
      const dx = point.x - pointer.start.x;
      const dy = point.y - pointer.start.y;
      if (dy > 24 && dy > Math.abs(dx) * .64) {
        model.lastAshTap = undefined;
        releaseBreath(false);
        pickUp(point, model.stage === "burning");
      }
    }
    if (pointer.kind === "drag") {
      pointer.anchor = point;
      rubInTray(point);
    }
    pointer.last = point;
  }

  function settleDrag(current, cancelled) {
    if (model.ready && !cancelled) {
      finish();
    } else if (model.ready) {
      model.parked = true;
      enterTray();
    } else if (!cancelled && current.inBowl) {
      model.parked = true;
      enterTray();
    } else if (current.early && model.fuel > 0 && !model.parked) {
      setStage("burning");
    }
    model.rubbing = 0;
    model.rubbedBack = false;
  }

  function endPointer(cancelled) {
    if (!pointer) return;
    const current = pointer;
    pointer = undefined;
    if (current.kind === "breath") endBreathGesture(current, cancelled);
    if (current.kind === "match") model.matchLit = false;
    if (current.kind === "drag") settleDrag(current, cancelled);
    if (surface.hasPointerCapture(current.id)) surface.releasePointerCapture(current.id);
    updateHint();
  }

  function endBreathGesture(current, cancelled) {
    const moved = Math.hypot(current.last.x - current.start.x, current.last.y - current.start.y);
    const isAshTap = !cancelled && model.stage === "burning"
      && current.onCigarette && model.held < .2 && moved < 13;
    if (!isAshTap) {
      model.lastAshTap = undefined;
      releaseBreath(!cancelled);
      return;
    }
    releaseBreath(false);
    const previous = model.lastAshTap;
    if (previous && previous.type === current.type && elapsed - previous.at <= .36
      && Math.hypot(previous.x - current.last.x, previous.y - current.last.y) < 42) {
      model.lastAshTap = undefined;
      flickAsh();
    } else {
      model.lastAshTap = { ...current.last, at: elapsed, type: current.type };
    }
  }

  function cancelInput() {
    endPointer(true);
    if (keyHeld) {
      keyHeld = false;
      releaseBreath(false);
    }
  }

  surface.addEventListener("pointerdown", onDown);
  surface.addEventListener("pointermove", onMove);
  surface.addEventListener("pointerup", (event) => {
    if (pointer?.id !== event.pointerId) return;
    onMove(event);
    endPointer(false);
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    surface.addEventListener(event, (e) => {
      if (pointer?.id === e.pointerId) endPointer(true);
    });
  }
  surface.addEventListener("contextmenu", (event) => event.preventDefault());
  surface.addEventListener("keydown", (event) => {
    if (event.code !== "Space" && event.code !== "Escape" && event.code !== "KeyF") return;
    event.preventDefault();
    if (event.repeat || pointer) return;
    advance(performance.now());
    if (event.code === "KeyF") {
      if (!keyHeld) flickAsh();
      return;
    }
    if (event.code === "Escape") {
      if (model.stage === "burning") enterTray();
      return;
    }
    switch (model.stage) {
      case "closed": setStage("open"); break;
      case "open": extractCigarette(); break;
      case "match": beginBurn(); break;
      case "burning":
        keyHeld = true;
        startBreath();
        break;
      case "tray":
        model.stoppedAt ??= elapsed;
        finish();
        break;
      default: break;
    }
  });
  surface.addEventListener("keyup", (event) => {
    if (event.code !== "Space" || !keyHeld) return;
    advance(performance.now());
    keyHeld = false;
    releaseBreath(true);
  });
  surface.addEventListener("blur", cancelInput);
  document.addEventListener("visibilitychange", () => {
    advance(performance.now());
    if (document.hidden) cancelInput();
  });
  window.addEventListener("pagehide", cancelInput);
  resize();
  reset();
  new ResizeObserver(resize).observe(surface);
  requestAnimationFrame(frame);
})();
