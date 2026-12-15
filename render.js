"use strict";

const ART = (() => {
  const paper = 172;
  const filter = 50;
  const radius = 6.9;
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const mix = (a, b, amount) => a + (b - a) * amount;
  const ease = (value) => 1 - (1 - clamp(value)) ** 3;
  const hash = (n) => {
    const value = Math.sin(n * 127.1 + 31.9) * 43758.5453;
    return value - Math.floor(value);
  };

  function texture(width, height, painter) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    painter(canvas.getContext("2d"), width, height);
    return canvas;
  }

  const grain = texture(384, 384, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const color = hash(i);
      pixels.data.fill(color > .53 ? 240 : 0, i * 4, i * 4 + 3);
      pixels.data[i * 4 + 3] = Math.abs(color - .53) * 21;
    }
    ctx.putImageData(pixels, 0, 0);
  });

  const paperTexture = texture(paper, 16, (ctx) => {
    for (let x = 0; x < paper; x += 2) {
      ctx.fillStyle = x % 4 ? "#5c514119" : "#ffffff2d";
      ctx.fillRect(x, 0, 1, 16);
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 3 ? "#574d3b18" : "#ffffff46";
      ctx.fillRect(hash(i) * paper, hash(i + 3) * 16, .3 + hash(i + 72) * 1.3, .5);
    }
  });

  const filterTexture = texture(filter, 16, (ctx) => {
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 ? "#68402155" : "#ffe0aa7b";
      ctx.fillRect(hash(i + 941) * filter, hash(i + 31) * 16, .35 + hash(i + 17) * 2, .45 + hash(i + 13));
    }
  });

  const mist = Array.from({ length: 4 }, (_, shape) => texture(128, 128, (ctx) => {
    const pixels = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const u = (x - 63.5) / 63.5;
        const v = (y - 63.5) / 63.5;
        const distance = Math.hypot(u, v);
        const waves = .57 + .19 * Math.sin(u * 8 + v * 6 + shape * 2)
          + .14 * Math.cos(v * 17 - u * 11 + shape) + .09 * Math.sin(u * 27 + v * 18);
        const fade = clamp(1 - distance * distance) ** 2.25;
        const i = (y * 128 + x) * 4;
        pixels.data[i] = 194;
        pixels.data[i + 1] = 192;
        pixels.data[i + 2] = 185;
        pixels.data[i + 3] = Math.round(fade * waves * 240);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }));

  function gradient(ctx, x1, y1, x2, y2, stops) {
    const fill = ctx.createLinearGradient(x1, y1, x2, y2);
    for (const [position, color] of stops) fill.addColorStop(position, color);
    return fill;
  }

  function shape(ctx, points, fill, stroke, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function oval(ctx, x, y, rx, ry, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function softShadow(ctx, x, y, rx, ry, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, "rgba(0,0,0," + opacity + ")");
    fill.addColorStop(.53, "rgba(0,0,0," + opacity * .74 + ")");
    fill.addColorStop(1, "#0000");
    ctx.fillStyle = fill;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function background(ctx, w, h) {
    ctx.fillStyle = "#171615";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * .42, h * .47);
    ctx.scale(Math.max(w * .7, 320), h * .67);
    const light = ctx.createRadialGradient(-.09, -.09, .05, 0, 0, 1);
    light.addColorStop(0, "#3c3731");
    light.addColorStop(.52, "#2d2925");
    light.addColorStop(1, "#1a1917");
    ctx.fillStyle = light;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
    ctx.fillStyle = ctx.createPattern(grain, "repeat");
    ctx.fillRect(0, 0, w, h);
  }

  const packSlots = [7, 6, 7].flatMap((count, row) => (
    Array.from({ length: count }, (_, col) => ({
      id: row * 7 + col, x: (col - (count - 1) / 2) * 11.3 + 11 - row * 4.6,
      y: -97 + row * 13 + (col - (count - 1) / 2) * .4,
    }))
  ));

  function pack(ctx, x, y, tilt, lift, opacity, stock, picked) {
    ctx.save();
    ctx.globalAlpha *= opacity;
    softShadow(ctx, x + 13, y + 48, 95, 74, .79);
    ctx.translate(x, y);
    ctx.rotate(tilt);

    shape(ctx, [[46,-61],[58,-69],[58,64],[46,73]], gradient(ctx,46,0,58,0,[[0,"#827b67"],[.39,"#6e6857"],[1,"#544e40"]]), "#322e26", .65);
    shape(ctx, [[46,23],[58,19],[58,64],[46,73]], gradient(ctx,46,0,58,0,[[0,"#303a33"],[1,"#222921"]]), "#33382a", .4);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-49, -64, 96, 137, 2.2);
    ctx.clip();
    ctx.fillStyle = gradient(ctx,-57,-32,47,69,[[0,"#e5d9bf"],[.43,"#cfc1a6"],[1,"#ada28b"]]);
    ctx.fillRect(-49, -65, 97, 139);
    shape(ctx, [[-49,43],[47,23],[47,74],[-49,74]], gradient(ctx,-49,44,46,76,[[0,"#5a6753"],[.46,"#495447"],[1,"#3a4439"]]));
    ctx.strokeStyle = "#d9c5a0";
    ctx.lineWidth = .72;
    ctx.beginPath();
    ctx.moveTo(-50, 45);
    ctx.lineTo(47, 24.8);
    ctx.stroke();
    ctx.fillStyle = ctx.createPattern(grain, "repeat");
    ctx.fillRect(-49, -65, 97, 139);
    ctx.restore();
    ctx.strokeStyle = "#28251c98";
    ctx.lineWidth = .75;
    ctx.beginPath();
    ctx.roundRect(-49, -64, 96, 137, 2.2);
    ctx.stroke();
    ctx.strokeStyle = "#f4e6cd8e";
    ctx.beginPath();
    ctx.moveTo(-48, 39);
    ctx.lineTo(-48, -60);
    ctx.stroke();
    ctx.strokeStyle = "#b2a58e78";
    ctx.beginPath();
    ctx.moveTo(-46.8, 70.7);
    ctx.lineTo(44.6, 70.7);
    ctx.stroke();

    if (lift < .99) {
      ctx.save();
      ctx.globalAlpha *= 1 - lift;
      shape(ctx, [[-49,-67],[-37,-76],[57,-76],[58,-69],[47,-66]], gradient(ctx,-40,-78,28,-65,[[0,"#eadbb9"],[1,"#bdb091"]]), "#786f5b", .58);
      shape(ctx, [[47,-66],[58,-70],[58,-39],[47,-31]], "#968a72", "#6c6351", .65);
      shape(ctx, [[-49,-67],[47,-67],[47,-31],[-49,-31]], gradient(ctx,-42,-67,29,-31,[[0,"#eee2c9"],[.55,"#d8c9ac"],[1,"#c6b99e"]]), "#807761", .58);
      ctx.strokeStyle = "#f4e7caaa";
      ctx.beginPath();
      ctx.moveTo(-47,-65.8);
      ctx.lineTo(46,-65.8);
      ctx.stroke();
      ctx.restore();
    }
    if (lift > .01) {
      ctx.save();
      ctx.globalAlpha *= ease(lift);
      ctx.translate(0, -58);
      ctx.scale(1, .46 + .54 * lift);
      ctx.translate(0, 58);
      shape(ctx, [[-37,-105],[56,-105],[47,-53],[-49,-54]], "#544b3b", "#a89c82", .85);
      shape(ctx, [[-37,-105],[56,-105],[53,-145],[-32,-146]], gradient(ctx,-23,-150,29,-103,[[0,"#f0e3c6"],[.46,"#c7b799"],[1,"#97876e"]]), "#5f5646", .75);
      shape(ctx, [[-33,-108],[51,-108],[49,-141],[-29,-142]], gradient(ctx,-12,-145,16,-107,[[0,"#a9977b"],[.48,"#c4b59c"],[1,"#95836a"]]), "#685b49aa", .65);
      shape(ctx, [[-34,-103],[53,-103],[44,-55],[-46,-55]], gradient(ctx,-30,-102,34,-55,[[0,"#dbd1b7"],[.41,"#7e7462"],[.62,"#d0c5ad"],[1,"#b5a484"]]));
      shape(ctx, [[-30,-101],[50,-101],[41,-59],[-43,-59]], "#262219");
      for (const slot of packSlots) {
        const { id, x: sx, y: sy } = slot;
        if (!stock.has(id) || picked === id) {
          oval(ctx, sx, sy + 1.6, 5.2, 4.4, "#181512", "#615647", .55);
          continue;
        }
        oval(ctx, sx + .7, sy + 5.2, 5.1, 3.9, "#181410aa");
        ctx.fillStyle = gradient(ctx, sx - 5, sy, sx + 5, sy, [[0,"#604939"],[.47,"#bd9a73"],[1,"#876847"]]);
        ctx.fillRect(sx - 4.85, sy, 9.7, 4.1);
        oval(ctx, sx, sy + 3.8, 4.85, 2.5, "#a48361");
        oval(ctx, sx, sy, 5.05, 4.1, "#d0c7b4", "#8c7c65", .65);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = "#72624a57";
          ctx.fillRect(sx - 3.5 + hash(id * 7 + i) * 7, sy - 2.1 + hash(i + id) * 4.2, .55, .55);
        }
      }
      shape(ctx, [[-49,-55],[-32,-55],[-27,-50],[24,-50],[29,-55],[46,-55],[46,-47],[-49,-47]], gradient(ctx,-40,-57,27,-46,[[0,"#eadac0"],[.54,"#baac91"],[1,"#ddd0b4"]]), "#7d705c", .6);
      ctx.restore();
    }
    ctx.restore();
  }

  function match(ctx, x, y, angle, flame, elapsed, opacity, charred = false) {
    ctx.save();
    ctx.globalAlpha *= opacity;
    softShadow(ctx, x + 5, y + 13, 42, 11, .58);
    ctx.translate(x, y);
    ctx.rotate(angle);
    shape(ctx, [[0,-1.6],[49,-1.9],[51,-.7],[50,1.65],[0,1.5]], gradient(ctx,0,-2,0,2,[[0,"#dfc19a"],[.53,"#a78562"],[1,"#63533f"]]));
    ctx.fillStyle = "#5343327d";
    for (let i = 0; i < 15; i++) {
      ctx.fillRect(hash(i) * 49, hash(i + 46) * 2.5 - 1.3, 2 + hash(i + 14) * 7, .22);
    }
    if (charred) {
      ctx.fillStyle = gradient(ctx,0,0,17,0,[[0,"#1c1714"],[.48,"#4c3023"],[1,"#4c302300"]]);
      ctx.fillRect(0,-1.8,17,3.35);
    }
    oval(ctx, 0, 0, 5.2, 3.45, flame > .04 ? "#a65333" : charred ? "#332820" : "#756054", flame > .04 ? "#eea46b" : "#a58b767a", .5);
    ctx.rotate(-angle);
    if (flame > .01) {
      ctx.globalAlpha *= Math.sqrt(flame);
      ctx.scale(.45 + .55 * flame, .2 + .8 * flame);
      const flameHeight = 17 + Math.sin(elapsed * 28) * 1.7 + Math.sin(elapsed * 17) * 1.9;
      const glow = ctx.createRadialGradient(0,-4,0,0,-4,29);
      glow.addColorStop(0,"#ffb27451");
      glow.addColorStop(1,"#ff7b3400");
      oval(ctx, 0, -4, 29, 29, glow);
      ctx.beginPath();
      ctx.moveTo(-3.7, 1);
      ctx.bezierCurveTo(-8,-4,-1,-10,2,-flameHeight);
      ctx.bezierCurveTo(1,-9,9,-5,4.1,.6);
      ctx.quadraticCurveTo(0,4,-3.7,1);
      ctx.fillStyle = gradient(ctx,0,-19,0,4,[[0,"#e77735b0"],[.48,"#f6a859"],[.83,"#ffe5ad"],[1,"#fcd4a5a0"]]);
      ctx.fill();
    }
    ctx.restore();
  }

  function front(x, y, variation, time, heat) {
    return x + variation * (Math.sin(y * .9 + x * .26) * 1.08
      + Math.sin(y * 2.27 - x * .19) * .52 + Math.cos(y * .48 - x * .61) * .85
      + Math.sin(time * 16 + y * 1.8) * (.13 + heat * .22));
  }

  function ashReach(y, ash, seed) {
    const row = (y + radius) * 1.24;
    const index = Math.floor(row);
    const fraction = row - index;
    const roughness = mix(hash(index + seed), hash(index + seed + 1), fraction) - .5;
    const center = (hash(seed + 340) - .5) * .24;
    const profile = 1 - .45 * Math.abs(y / radius - center) ** 1.47;
    return Math.max(ash * .21, ash * profile + roughness * Math.min(6.6, ash * .67));
  }

  function paintAsh(ctx, edge, ash, seed, rootAt, thickness = 1) {
    ctx.save();
    ctx.scale(1, thickness);
    ctx.beginPath();
    const steps = 22;
    for (let step = 0; step <= steps; step++) {
      const y = -radius + step * 2 * radius / steps;
      const x = rootAt(y);
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let step = steps; step >= 0; step--) {
      const y = -radius + step * 2 * radius / steps;
      ctx.lineTo(Math.min(rootAt(y) - .16, edge - ashReach(y, ash, seed)), y * .9);
    }
    ctx.closePath();
    ctx.clip();
    const bound = edge - ash * 1.32 - 2;
    ctx.fillStyle = gradient(ctx,0,-radius,0,radius,[[0,"#ded9d0"],[.17,"#aaa69b"],[.43,"#79736c"],[.64,"#514b46"],[.84,"#9d978e"],[1,"#59554f"]]);
    ctx.fillRect(bound, -radius, edge - bound + 4, radius * 2);
    for (let column = Math.floor(bound / 2.4); column * 2.4 < edge + 3; column++) {
      for (let row = 0; row < 9; row++) {
        const mote = seed + column * 31 + row * 7;
        const gx = column * 2.4 + hash(mote) * 2.6;
        const gy = -radius + (row + hash(mote + 11)) * radius * 2 / 9;
        const edgeRow = row < 2 || row > 6;
        const colors = edgeRow ? ["#fff6e5c5","#c1b9a9ab","#4c453b9f"] : ["#28241fbb","#bcb2a388","#797069b5"];
        ctx.fillStyle = colors[Math.floor(hash(mote + 51) * colors.length)];
        ctx.fillRect(gx, gy, .32 + hash(mote + 21) * 3.1, .34 + hash(mote + 31) * 1.03);
      }
    }
    ctx.fillStyle = gradient(ctx,edge-3.2,0,edge+1,0,[[0,"#352b2100"],[1,"#30261ec7"]]);
    ctx.fillRect(edge - 3.2, -radius, 5.7, radius * 2);
    ctx.restore();
  }

  function ashFragment(ctx, fragment) {
    const { x, y, angle, length, seed, age, life } = fragment;
    ctx.save();
    ctx.globalAlpha *= clamp((life - age) * 2.5);
    ctx.translate(x, y);
    ctx.rotate(angle);
    const edge = length * .5;
    paintAsh(ctx, edge, length, seed, (row) => edge + Math.sin(row * .93 + seed) * 1.25, .82);
    ctx.restore();
  }

  function cigarette(ctx, pose, { fuel = paper, ash = 0, ashSeed = 19, heat = 0, started = false, time = 0, shadow = true }) {
    const seam = -filter;
    const edge = seam - fuel;
    const ashEnd = edge - ash;
    const variation = started ? Math.min(1, (paper - fuel) * 1.1 + .23) : 0;
    ctx.save();
    if (shadow) {
      ctx.save();
      ctx.translate(pose.x + 2, pose.y + 14);
      ctx.rotate(pose.angle * .88);
      softShadow(ctx, (ashEnd - 3) / 2, 0, (4 - ashEnd) / 2 + 8, 15, .63);
      ctx.restore();
    }
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.angle);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(seam + .9, -radius);
    for (let y = -radius; y <= radius + .1; y += radius / 7) {
      ctx.lineTo(Math.min(seam + .9, front(edge, y, variation, time, heat)), y);
    }
    ctx.lineTo(seam + .9, radius);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = gradient(ctx,0,-radius,0,radius,[[0,"#aaa79d"],[.17,"#d9d6c9"],[.39,"#efeade"],[.59,"#d3cfc0"],[.86,"#9c9688"],[1,"#747064"]]);
    ctx.fillRect(-filter - paper - 3, -radius, paper + 5, radius * 2);
    ctx.drawImage(paperTexture, -filter - paper, -radius, paper, radius * 2);
    if (started) {
      ctx.fillStyle = gradient(ctx,edge,0,edge+14,0,[[0,"#34271f"],[.23,"#675042"],[.61,"#b18c6590"],[1,"#b28a6500"]]);
      ctx.fillRect(edge - 3, -radius, 17, radius * 2);
    } else {
      oval(ctx, edge + .75, 0, 1.55, radius - .15, "#b2a48d", "#ded8c9", .65);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(seam, -radius, filter + .6, radius * 2, [0, 2.6, 2.6, 0]);
    ctx.clip();
    ctx.fillStyle = gradient(ctx,0,-radius,0,radius,[[0,"#826245"],[.19,"#bb956c"],[.39,"#d1ae83"],[.63,"#b18b63"],[1,"#6f523a"]]);
    ctx.fillRect(seam, -radius, filter + 1, radius * 2);
    ctx.drawImage(filterTexture, seam, -radius, filter, radius * 2);
    ctx.fillStyle = "#4c372434";
    ctx.fillRect(seam + .3, -radius, .7, radius * 2);
    ctx.fillStyle = "#e4c4a357";
    ctx.fillRect(seam + 2, -radius, .6, radius * 2);
    ctx.restore();
    oval(ctx, -1, 0, 1.55, radius - .1, "#b3a38b", "#c5ab88", .5);

    if (started && ash > .15) {
      paintAsh(ctx, edge, ash, ashSeed, (y) => Math.min(front(edge, y, variation, time, heat), edge + 2));
    }

    if (heat > .002 && started) {
      const glowSize = 10 + heat * 15;
      const glow = ctx.createRadialGradient(edge - 1,0,0,edge - 1,0,glowSize);
      glow.addColorStop(0,"rgba(245,100,32," + heat * .42 + ")");
      glow.addColorStop(1,"#ff6b3300");
      oval(ctx, edge - 1, 0, glowSize, glowSize, glow);
      for (let i = 0; i < 35; i++) {
        const y = (hash(i + 110) - .5) * radius * 1.91;
        const flicker = .77 + Math.sin(time * (10 + hash(i) * 13) + i) * .23;
        const x = front(edge, y, variation, time, heat) - hash(i + 98) * (1.1 + 4.7 * heat);
        ctx.fillStyle = "rgba(255," + Math.round(44 + 133 * heat * flicker) + ",42," + clamp((.35 + hash(i+8)) * heat * 1.65) + ")";
        ctx.fillRect(x, y, .34 + hash(i + 4) * (1.2 + heat), .37 + hash(i + 8) * 1.03);
      }
    }
    ctx.restore();
  }

  function tray(ctx, x, y, opacity, highlight, marks) {
    ctx.save();
    ctx.globalAlpha *= opacity;
    softShadow(ctx, x + 5, y + 24, 109, 35, .78);
    ctx.translate(x, y);
    oval(ctx, 0, 9, 87.5, 41, gradient(ctx,0,-16,0,49,[[0,"#423d36"],[.65,"#302c27"],[1,"#171614"]]), "#141311");
    oval(ctx, 0, 0, 87.5, 42, gradient(ctx,-22,-38,13,40,[[0,"#83786a"],[.35,"#504941"],[.66,"#35312c"],[1,"#726758"]]), "#95887994", .85);
    oval(ctx, 0, -1, 73.5, 33.4, gradient(ctx,0,-35,0,32,[[0,"#1d1a17"],[.45,"#25221e"],[.86,"#50483d"],[1,"#4d463c"]]), "#211e1a", 1.3);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0,-1,72,32,0,0,Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = ctx.createPattern(grain,"repeat");
    ctx.fillRect(-74,-34,148,70);
    for (let i = 0; i < 42; i++) {
      const dx = (hash(i + 601) - .5) * 135;
      const dy = (hash(i + 711) - .5) * 56;
      ctx.strokeStyle = i % 3 ? "#9d8f7836" : "#17141263";
      ctx.lineWidth = .45;
      ctx.beginPath();
      ctx.moveTo(dx,dy);
      ctx.lineTo(dx + hash(i)*4,dy - 2.1);
      ctx.stroke();
    }
    ctx.lineCap = "round";
    for (const mark of marks) {
      const { x1, y1, x2, y2, strength, seed } = mark;
      ctx.strokeStyle = "rgba(15,12,10," + strength * .61 + ")";
      ctx.lineWidth = 2.4 + strength * 3.7;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const step = hash(seed + i);
        ctx.fillStyle = i % 3 ? "#c3b9a981" : "#332d27d0";
        const px = mix(x1, x2, step) + (hash(seed + i + 15) - .5) * 5;
        const py = mix(y1, y2, step) + (hash(seed + i + 46) - .5) * 7;
        ctx.fillRect(px, py, .6 + hash(seed + i + 78) * 2, .45 + hash(seed + i + 92));
      }
    }
    ctx.restore();
    for (const side of [-1,1]) {
      ctx.save();
      ctx.translate(side * 69, side * -16);
      ctx.rotate(side * -.26);
      oval(ctx,0,0,15.4,4.7,gradient(ctx,0,-5,0,5,[[0,"#91847680"],[.5,"#24211d"],[1,"#4e463b"]]), "#2e2923", .6);
      ctx.restore();
    }
    if (highlight > 0) {
      ctx.strokeStyle = "rgba(202,172,137," + highlight * .54 + ")";
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.ellipse(0,0,87,41,0,.04,Math.PI * .88);
      ctx.stroke();
    }
    ctx.restore();
  }

  return { paper, filter, radius, mist, packSlots, clamp, mix, ease, hash, background, pack, match, cigarette, ashFragment, tray };
})();
