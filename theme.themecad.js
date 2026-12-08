export default {
  project: 'Chromatic Breakout',

  output: {
    css: 'tokens.css',
    manifest: 'themes.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute', 'class'],
    defaultTheme: 'synthwave',
    fallback: false,
  },

  pcad: `space oklab
units none deg
gamut srgb

var canvasL  = 0.27  locked
var canvasC  = 0.13  locked
var canvasH  = 305   locked
var brandL   = 0.80  locked
var brandC   = 0.17  locked
var brandH   = 340   locked
var stepL    = 0.06  locked
var textL    = 0.94  locked
var mutedL   = 0.80  locked
var borderL  = 0.68  locked
var focalL   = 0.93  locked
var accentC  = 0.16  locked
var brickC   = 0.15  locked

# orientation references (not exported)
point readingGray at oklch(86% 0.04 315)   orientation
point dangerRef   at oklch(78% 0.16 25)    orientation
point successRef  at oklch(80% 0.15 148)   orientation

# primary tokens (derived so perceptual contrast + gamut hold along transitions)
point canvas      at oklch(27% 0.13 305)   derived
point brand       at oklch(80% 0.17 340)   derived

# derived UI tokens (chromatic analogous surface ramp + tinted ink + colorful borders)
point surface1  at oklch(33% 0.13 315)   derived
point surface2  at oklch(39% 0.13 325)   derived
point text      at oklch(94% 0.04 315)   derived
point textMuted at oklch(80% 0.04 315)   derived
point border    at oklch(68% 0.11 340)   derived
point link      at oklch(80% 0.17 340)   derived

# derived game spectrum tokens
point accent    at oklch(80% 0.16 155)   derived
point paddle    at oklch(93% 0.10 340)   derived
point ball      at oklch(93% 0.09 155)   derived
point brick1    at oklch(80% 0.15 10)    derived
point brick2    at oklch(80% 0.15 70)    derived
point brick3    at oklch(80% 0.15 130)   derived
point brick4    at oklch(80% 0.15 190)   derived
point brick5    at oklch(80% 0.15 250)   derived
point brick6    at oklch(80% 0.15 310)   derived
point gravity   at oklch(80% 0.15 115)   derived
point portal    at oklch(80% 0.15 205)   derived
point danger    at oklch(80% 0.16 25)    derived
point success   at oklch(80% 0.15 148)   derived

# anchor targets (soft in L so contrast wins over mid-gray saddles; strong in C/H to stay vivid)
L canvas = canvasL weight 0.6
C canvas = canvasC weight 6
H canvas = canvasH weight 5
L brand  = brandL  weight 0.6
C brand  = brandC  weight 4
H brand  = brandH  weight 5

# strict sRGB gamut enforcement on all exported tokens
gamut canvas    <= 0 weight 30
gamut brand     <= 0 weight 30
gamut surface1  <= 0 weight 30
gamut surface2  <= 0 weight 30
gamut text      <= 0 weight 30
gamut textMuted <= 0 weight 30
gamut border    <= 0 weight 30
gamut link      <= 0 weight 30
gamut accent    <= 0 weight 30
gamut paddle    <= 0 weight 30
gamut ball      <= 0 weight 30
gamut brick1    <= 0 weight 30
gamut brick2    <= 0 weight 30
gamut brick3    <= 0 weight 30
gamut brick4    <= 0 weight 30
gamut brick5    <= 0 weight 30
gamut brick6    <= 0 weight 30
gamut gravity   <= 0 weight 30
gamut portal    <= 0 weight 30
gamut danger    <= 0 weight 30
gamut success   <= 0 weight 30

# chromatic surface ramp (analogous hue rotation + minimum separation so surfaces never collapse)
dL canvas surface1   = stepL weight 2.5
dL surface1 surface2 = stepL weight 2.5
distance canvas surface1   >= 0.05 weight 5
distance surface1 surface2 >= 0.05 weight 5
dH canvas surface1   = 10 weight 0.6
dH surface1 surface2 = 10 weight 0.6
lock C canvas surface1 surface2 weight 1.2

# reading family (tinted chromatic ink with strong contrast against canvas AND elevated surfaces)
lock H readingGray text textMuted
lock C readingGray text textMuted weight 1.5
L text = textL weight 0.3
L textMuted = mutedL weight 0.3
contrast text canvas        >= 7   weight 5
contrast text surface1      >= 5.5 weight 4
contrast text surface2      >= 4.5 weight 4
contrast textMuted canvas   >= 4.5 weight 4
contrast textMuted surface1 >= 4   weight 3
contrast textMuted surface2 >= 3.5 weight 3

# colorful borders aligned to brand hue
lock H brand border weight 1.5
C border = 0.11 weight 1.5
L border = borderL weight 0.3
contrast border canvas >= 3 weight 3

# brand, link, accent
contrast brand canvas >= 4.5 weight 4
lock H brand link
lock L brand link weight 0.5
lock C brand link weight 0.5
contrast link canvas   >= 4.5 weight 4
contrast link surface1 >= 4   weight 3

dH brand accent = 175
lock L brand accent weight 0.5
C accent = accentC weight 2
contrast accent canvas >= 4.5 weight 4

# focal entities (vivid glowing paddle & ball)
lock H brand paddle
L paddle = focalL weight 0.3
C paddle = 0.10 weight 1.5
contrast paddle canvas >= 7 weight 5

lock H accent ball
L ball = focalL weight 0.3
C ball = 0.09 weight 1.5
contrast ball canvas >= 7 weight 5

# brick chord (6-color hexagonal harmonic spectrum distributed every 60° around brand)
dH brand brick1 = 30
dH brand brick2 = 90
dH brand brick3 = 150
dH brand brick4 = -150
dH brand brick5 = -90
dH brand brick6 = -30
lock L brand brick1 weight 0.5
lock L brand brick2 weight 0.5
lock L brand brick3 weight 0.5
lock L brand brick4 weight 0.5
lock L brand brick5 weight 0.5
lock L brand brick6 weight 0.5
C brick1 = brickC weight 2
C brick2 = brickC weight 2
C brick3 = brickC weight 2
C brick4 = brickC weight 2
C brick5 = brickC weight 2
C brick6 = brickC weight 2
contrast brick1 canvas >= 4.5 weight 4
contrast brick2 canvas >= 4.5 weight 4
contrast brick3 canvas >= 4.5 weight 4
contrast brick4 canvas >= 4.5 weight 4
contrast brick5 canvas >= 4.5 weight 4
contrast brick6 canvas >= 4.5 weight 4

# special rule indicators
dH brand gravity = 135
dH brand portal  = -135
lock L brand gravity weight 0.5
lock L brand portal  weight 0.5
C gravity = brickC weight 2
C portal  = brickC weight 2
contrast gravity canvas >= 4.5 weight 4
contrast portal  canvas >= 4.5 weight 4

# semantic status
lock H dangerRef danger
lock L brand danger weight 0.5
C danger = 0.16 weight 2
contrast danger canvas >= 4.5 weight 4

lock H successRef success
lock L brand success weight 0.5
C success = 0.15 weight 2
contrast success canvas >= 4.5 weight 4

# ---- 9 bold, colorful, unconventional themes ----------------------------

theme synthwave {
  # Ultraviolet Arcade: lush violet canvas, hot magenta-coral brand, electric cyan-mint accent
  var canvasL = 0.27
  var canvasC = 0.13
  var canvasH = 305
  var brandL  = 0.80
  var brandC  = 0.17
  var brandH  = 340
  canvas      at oklch(27% 0.13 305)
  brand       at oklch(80% 0.17 340)
  readingGray at oklch(86% 0.04 315)
  surface1    at oklch(33% 0.13 315)
  surface2    at oklch(39% 0.13 325)
  text        at oklch(94% 0.04 315)
  textMuted   at oklch(80% 0.04 315)
  border      at oklch(68% 0.11 340)
  link        at oklch(80% 0.17 340)
  accent      at oklch(80% 0.16 155)
  paddle      at oklch(93% 0.10 340)
  ball        at oklch(93% 0.09 155)
  brick1      at oklch(80% 0.15 10)
  brick2      at oklch(80% 0.15 70)
  brick3      at oklch(80% 0.15 130)
  brick4      at oklch(80% 0.15 190)
  brick5      at oklch(80% 0.15 250)
  brick6      at oklch(80% 0.15 310)
  gravity     at oklch(80% 0.15 115)
  portal      at oklch(80% 0.15 205)
}

theme blueprint {
  # Electric Cobalt: saturated royal ultramarine canvas, blazing marigold brand, aqua accents
  var canvasL = 0.28
  var canvasC = 0.135
  var canvasH = 262
  var brandL  = 0.82
  var brandC  = 0.16
  var brandH  = 78
  canvas      at oklch(28% 0.135 262)
  brand       at oklch(82% 0.16 78)
  readingGray at oklch(88% 0.04 220)
  surface1    at oklch(34% 0.135 272)
  surface2    at oklch(40% 0.135 282)
  text        at oklch(95% 0.04 220)
  textMuted   at oklch(82% 0.04 220)
  border      at oklch(70% 0.11 78)
  link        at oklch(82% 0.16 78)
  accent      at oklch(82% 0.15 253)
  paddle      at oklch(93% 0.10 78)
  ball        at oklch(93% 0.09 253)
  brick1      at oklch(82% 0.15 108)
  brick2      at oklch(82% 0.15 168)
  brick3      at oklch(82% 0.15 228)
  brick4      at oklch(82% 0.15 288)
  brick5      at oklch(82% 0.15 348)
  brick6      at oklch(82% 0.15 48)
  gravity     at oklch(82% 0.15 213)
  portal      at oklch(82% 0.15 303)
}

theme forest {
  # Emerald Canopy: rich jade-emerald canvas, electric lime brand, orchid-violet accents
  var canvasL = 0.27
  var canvasC = 0.075
  var canvasH = 165
  var brandL  = 0.82
  var brandC  = 0.16
  var brandH  = 128
  canvas      at oklch(27% 0.075 165)
  brand       at oklch(82% 0.16 128)
  readingGray at oklch(88% 0.04 145)
  surface1    at oklch(33% 0.075 175)
  surface2    at oklch(39% 0.075 185)
  text        at oklch(95% 0.04 145)
  textMuted   at oklch(82% 0.04 145)
  border      at oklch(70% 0.11 128)
  link        at oklch(82% 0.16 128)
  accent      at oklch(82% 0.15 303)
  paddle      at oklch(93% 0.10 128)
  ball        at oklch(93% 0.09 303)
  brick1      at oklch(82% 0.15 158)
  brick2      at oklch(82% 0.15 218)
  brick3      at oklch(82% 0.15 278)
  brick4      at oklch(82% 0.15 338)
  brick5      at oklch(82% 0.15 38)
  brick6      at oklch(82% 0.15 98)
  gravity     at oklch(82% 0.15 263)
  portal      at oklch(82% 0.15 353)
}

theme rosewood {
  # Crimson Velvet: saturated carmine-ruby canvas, bright peach-coral brand, turquoise accent
  var canvasL = 0.26
  var canvasC = 0.105
  var canvasH = 18
  var brandL  = 0.81
  var brandC  = 0.16
  var brandH  = 34
  canvas      at oklch(26% 0.105 18)
  brand       at oklch(81% 0.16 34)
  readingGray at oklch(88% 0.04 42)
  surface1    at oklch(32% 0.105 28)
  surface2    at oklch(38% 0.105 38)
  text        at oklch(95% 0.04 42)
  textMuted   at oklch(82% 0.04 42)
  border      at oklch(70% 0.11 34)
  link        at oklch(81% 0.16 34)
  accent      at oklch(81% 0.15 209)
  paddle      at oklch(93% 0.10 34)
  ball        at oklch(93% 0.09 209)
  brick1      at oklch(81% 0.15 64)
  brick2      at oklch(81% 0.15 124)
  brick3      at oklch(81% 0.15 184)
  brick4      at oklch(81% 0.15 244)
  brick5      at oklch(81% 0.15 304)
  brick6      at oklch(81% 0.15 4)
  gravity     at oklch(81% 0.15 169)
  portal      at oklch(81% 0.15 259)
}

theme amberCrt {
  # Molten Ochre: rich warm copper-bronze canvas, solar gold brand, electric azure accent
  var canvasL = 0.26
  var canvasC = 0.072
  var canvasH = 58
  var brandL  = 0.83
  var brandC  = 0.16
  var brandH  = 86
  canvas      at oklch(26% 0.072 58)
  brand       at oklch(83% 0.16 86)
  readingGray at oklch(88% 0.045 82)
  surface1    at oklch(32% 0.072 68)
  surface2    at oklch(38% 0.072 78)
  text        at oklch(95% 0.045 82)
  textMuted   at oklch(82% 0.045 82)
  border      at oklch(70% 0.11 86)
  link        at oklch(83% 0.16 86)
  accent      at oklch(83% 0.15 261)
  paddle      at oklch(93% 0.10 86)
  ball        at oklch(93% 0.09 261)
  brick1      at oklch(83% 0.15 116)
  brick2      at oklch(83% 0.15 176)
  brick3      at oklch(83% 0.15 236)
  brick4      at oklch(83% 0.15 296)
  brick5      at oklch(83% 0.15 356)
  brick6      at oklch(83% 0.15 56)
  gravity     at oklch(83% 0.15 221)
  portal      at oklch(83% 0.15 311)
}

theme solstice {
  # Deep Peacock Teal: vivid oceanic teal canvas, blazing tangerine brand, periwinkle accent
  var canvasL = 0.28
  var canvasC = 0.078
  var canvasH = 212
  var brandL  = 0.81
  var brandC  = 0.16
  var brandH  = 48
  canvas      at oklch(28% 0.078 212)
  brand       at oklch(81% 0.16 48)
  readingGray at oklch(88% 0.04 195)
  surface1    at oklch(34% 0.078 222)
  surface2    at oklch(40% 0.078 232)
  text        at oklch(95% 0.04 195)
  textMuted   at oklch(82% 0.04 195)
  border      at oklch(70% 0.11 48)
  link        at oklch(81% 0.16 48)
  accent      at oklch(81% 0.15 223)
  paddle      at oklch(93% 0.10 48)
  ball        at oklch(93% 0.09 223)
  brick1      at oklch(81% 0.15 78)
  brick2      at oklch(81% 0.15 138)
  brick3      at oklch(81% 0.15 198)
  brick4      at oklch(81% 0.15 258)
  brick5      at oklch(81% 0.15 318)
  brick6      at oklch(81% 0.15 18)
  gravity     at oklch(81% 0.15 183)
  portal      at oklch(81% 0.15 273)
}

theme terracotta {
  # Sunlit Marigold Pop: vibrant mango-apricot canvas, deep royal cobalt brand & jewel bricks
  var canvasL = 0.87
  var canvasC = 0.11
  var canvasH = 76
  var brandL  = 0.42
  var brandC  = 0.17
  var brandH  = 264
  var stepL   = -0.055
  var textL   = 0.20
  var mutedL  = 0.36
  var borderL = 0.46
  var focalL  = 0.22
  canvas      at oklch(87% 0.11 76)
  brand       at oklch(42% 0.17 264)
  readingGray at oklch(26% 0.05 268)
  dangerRef   at oklch(42% 0.16 25)
  successRef  at oklch(42% 0.14 148)
  surface1    at oklch(81.5% 0.11 86)
  surface2    at oklch(76% 0.11 96)
  text        at oklch(20% 0.05 268)
  textMuted   at oklch(36% 0.05 268)
  border      at oklch(46% 0.12 264)
  link        at oklch(42% 0.17 264)
  accent      at oklch(42% 0.14 79)
  paddle      at oklch(22% 0.11 264)
  ball        at oklch(22% 0.09 79)
  brick1      at oklch(42% 0.15 294)
  brick2      at oklch(42% 0.15 354)
  brick3      at oklch(42% 0.14 54)
  brick4      at oklch(42% 0.14 114)
  brick5      at oklch(42% 0.14 174)
  brick6      at oklch(42% 0.14 234)
  gravity     at oklch(42% 0.14 39)
  portal      at oklch(42% 0.14 129)
  danger      at oklch(42% 0.16 25)
  success     at oklch(42% 0.14 148)
}

theme matcha {
  # Electric Chartreuse Pop: vibrant spring lime canvas, vivid magenta-plum brand & jewel bricks
  var canvasL = 0.88
  var canvasC = 0.12
  var canvasH = 132
  var brandL  = 0.42
  var brandC  = 0.17
  var brandH  = 330
  var stepL   = -0.055
  var textL   = 0.20
  var mutedL  = 0.36
  var borderL = 0.46
  var focalL  = 0.22
  canvas      at oklch(88% 0.12 132)
  brand       at oklch(42% 0.17 330)
  readingGray at oklch(26% 0.05 322)
  dangerRef   at oklch(42% 0.16 25)
  successRef  at oklch(42% 0.14 148)
  surface1    at oklch(82.5% 0.12 142)
  surface2    at oklch(77% 0.12 152)
  text        at oklch(20% 0.05 322)
  textMuted   at oklch(36% 0.05 322)
  border      at oklch(46% 0.12 330)
  link        at oklch(42% 0.17 330)
  accent      at oklch(42% 0.14 145)
  paddle      at oklch(22% 0.11 330)
  ball        at oklch(22% 0.09 145)
  brick1      at oklch(42% 0.15 0)
  brick2      at oklch(42% 0.14 60)
  brick3      at oklch(42% 0.14 120)
  brick4      at oklch(42% 0.14 180)
  brick5      at oklch(42% 0.15 240)
  brick6      at oklch(42% 0.15 300)
  gravity     at oklch(42% 0.14 105)
  portal      at oklch(42% 0.14 195)
  danger      at oklch(42% 0.16 25)
  success     at oklch(42% 0.14 148)
}

theme highContrast {
  # Bauhaus Acid: deep sapphire-ink canvas, blazing acid-yellow brand, maximum contrast
  var canvasL = 0.18
  var canvasC = 0.07
  var canvasH = 265
  var brandL  = 0.86
  var brandC  = 0.17
  var brandH  = 100
  var textL   = 0.97
  var mutedL  = 0.84
  var borderL = 0.72
  var focalL  = 0.95
  canvas      at oklch(18% 0.07 265)
  brand       at oklch(86% 0.17 100)
  readingGray at oklch(96% 0.025 230)
  surface1    at oklch(24% 0.07 275)
  surface2    at oklch(30% 0.07 285)
  text        at oklch(97% 0.025 230)
  textMuted   at oklch(84% 0.025 230)
  border      at oklch(72% 0.12 100)
  link        at oklch(86% 0.17 100)
  accent      at oklch(86% 0.16 275)
  paddle      at oklch(95% 0.10 100)
  ball        at oklch(95% 0.09 275)
  brick1      at oklch(86% 0.15 130)
  brick2      at oklch(86% 0.15 190)
  brick3      at oklch(86% 0.15 250)
  brick4      at oklch(86% 0.15 310)
  brick5      at oklch(86% 0.15 10)
  brick6      at oklch(86% 0.15 70)
  gravity     at oklch(86% 0.15 235)
  portal      at oklch(86% 0.15 325)
}

solver gauss-newton iterations 200 tolerance 1e-6`,

  preview: {
    html: `<h2>Chromatic Breakout</h2>
<p>Dynamic OKLab palette solved by ThemeCAD.</p>
<div class="card"><span class="chip b1"></span><span class="chip b2"></span><span class="chip b3"></span><span class="chip b4"></span><span class="chip b5"></span><span class="chip b6"></span></div>`,
    css: `body { margin: 0; padding: 20px; background: var(--color-canvas); color: var(--color-text); font: 14px/1.5 system-ui, sans-serif; }
.card { background: var(--color-surface-1); border: 1px solid var(--color-border); padding: 12px; border-radius: 8px; display: flex; gap: 8px; }
.chip { width: 32px; height: 18px; border-radius: 4px; display: inline-block; }
.b1 { background: var(--color-brick-1); } .b2 { background: var(--color-brick-2); } .b3 { background: var(--color-brick-3); } .b4 { background: var(--color-brick-4); } .b5 { background: var(--color-brick-5); } .b6 { background: var(--color-brick-6); }`,
  },
};
