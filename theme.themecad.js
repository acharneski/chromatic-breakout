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

var stepL    = 0.045
var textL    = 0.93
var mutedL   = 0.74
var borderL  = 0.54
var focalL   = 0.91
var accentC  = 0.12  shared
var brickC   = 0.11  shared

# inputs
point canvas      at oklch(14% 0.05 292)   anchor
point brand       at oklch(74% 0.14 328)   anchor
point warmth      at oklch(35% 0.05 292)   orientation
point readingGray at oklch(84% 0.015 292)  orientation
point dangerRef   at oklch(74% 0.14 25)    orientation
point successRef  at oklch(74% 0.13 148)   orientation

# derived UI tokens
point surface1  at oklch(18.5% 0.046 292) derived
point surface2  at oklch(23% 0.046 292)   derived
point text      at oklch(93% 0.015 292)   derived
point textMuted at oklch(74% 0.015 292)   derived
point border    at oklch(54% 0.015 292)   derived
point link      at oklch(74% 0.14 328)    derived

# derived game spectrum tokens
point accent    at oklch(74% 0.12 148)    derived
point paddle    at oklch(91% 0.05 328)    derived
point ball      at oklch(91% 0.04 148)    derived
point brick1    at oklch(74% 0.11 3)      derived
point brick2    at oklch(74% 0.11 63)     derived
point brick3    at oklch(74% 0.11 233)    derived
point brick4    at oklch(74% 0.11 293)    derived
point gravity   at oklch(74% 0.11 103)    derived
point portal    at oklch(74% 0.11 193)    derived
point danger    at oklch(74% 0.14 25)     derived
point success   at oklch(74% 0.13 148)    derived

# surfaces
dL canvas surface1 = stepL
dL surface1 surface2 = stepL
lock H warmth surface1 surface2 weight 0.3
lock C surface1 surface2
dC canvas surface2 = -0.004

# reading family
lock H readingGray text textMuted border
lock C readingGray text textMuted border
L text = textL weight 0.4
L textMuted = mutedL weight 0.4
L border = borderL weight 0.4
contrast text canvas      >= 7
contrast textMuted canvas >= 4.5
contrast border canvas    >= 3

# brand, link, accent
lock H brand link
lock L brand link
lock C brand link
contrast link canvas >= 4.5

dH brand accent = 180
lock L brand accent
C accent = accentC
contrast accent canvas >= 4.5

# focal entities (paddle & ball)
lock H brand paddle
L paddle = focalL weight 0.4
C paddle = 0.05
contrast paddle canvas >= 7

lock H accent ball
L ball = focalL weight 0.4
C ball = 0.04
contrast ball canvas >= 7

# brick chord (harmonic spectrum distributed around brand)
dH brand brick1 = 35
dH brand brick2 = 95
dH brand brick3 = -95
dH brand brick4 = -35
lock L brand brick1
lock L brand brick2
lock L brand brick3
lock L brand brick4
C brick1 = brickC
C brick2 = brickC
C brick3 = brickC
C brick4 = brickC
contrast brick1 canvas >= 4.5
contrast brick2 canvas >= 4.5
contrast brick3 canvas >= 4.5
contrast brick4 canvas >= 4.5

# special rule indicators
dH brand gravity = 135
dH brand portal  = -135
lock L brand gravity
lock L brand portal
C gravity = brickC
C portal  = brickC
contrast gravity canvas >= 4.5
contrast portal  canvas >= 4.5

# semantic status
lock H dangerRef danger
lock L brand danger
C danger = 0.14
contrast danger canvas >= 4.5

lock H successRef success
lock L brand success
C success = 0.13
contrast success canvas >= 4.5

theme synthwave {
  canvas      at oklch(14% 0.05 292)
  brand       at oklch(74% 0.14 328)
  warmth      at oklch(35% 0.05 292)
  readingGray at oklch(84% 0.015 292)
}

theme blueprint {
  canvas      at oklch(16% 0.055 252)
  brand       at oklch(76% 0.13 72)
  warmth      at oklch(34% 0.05 252)
  readingGray at oklch(88% 0.015 248)
  accent      at oklch(76% 0.12 252)
  brick1      at oklch(76% 0.11 107)
  brick2      at oklch(76% 0.11 167)
  brick3      at oklch(76% 0.11 337)
  brick4      at oklch(76% 0.11 37)
  gravity     at oklch(76% 0.11 207)
  portal      at oklch(76% 0.11 297)
}

theme forest {
  canvas      at oklch(15% 0.04 155)
  brand       at oklch(76% 0.13 132)
  warmth      at oklch(34% 0.04 155)
  readingGray at oklch(88% 0.015 150)
  accent      at oklch(76% 0.12 312)
  brick1      at oklch(76% 0.11 167)
  brick2      at oklch(76% 0.11 227)
  brick3      at oklch(76% 0.11 37)
  brick4      at oklch(76% 0.11 97)
  gravity     at oklch(76% 0.11 267)
  portal      at oklch(76% 0.11 357)
}

theme rosewood {
  canvas      at oklch(14% 0.048 350)
  brand       at oklch(75% 0.14 22)
  warmth      at oklch(32% 0.045 350)
  readingGray at oklch(88% 0.015 10)
  accent      at oklch(75% 0.12 202)
  brick1      at oklch(75% 0.11 57)
  brick2      at oklch(75% 0.11 117)
  brick3      at oklch(75% 0.11 287)
  brick4      at oklch(75% 0.11 347)
  gravity     at oklch(75% 0.11 157)
  portal      at oklch(75% 0.11 247)
}

theme amberCrt {
  canvas      at oklch(14% 0.028 68)
  brand       at oklch(76% 0.13 74)
  warmth      at oklch(32% 0.03 68)
  readingGray at oklch(88% 0.015 74)
  accent      at oklch(76% 0.12 254)
  brick1      at oklch(76% 0.11 109)
  brick2      at oklch(76% 0.11 169)
  brick3      at oklch(76% 0.11 339)
  brick4      at oklch(76% 0.11 39)
  gravity     at oklch(76% 0.11 209)
  portal      at oklch(76% 0.11 299)
}

theme solstice {
  canvas      at oklch(15% 0.05 274)
  brand       at oklch(75% 0.14 42)
  warmth      at oklch(34% 0.045 274)
  readingGray at oklch(88% 0.015 274)
  accent      at oklch(75% 0.12 222)
  brick1      at oklch(75% 0.11 77)
  brick2      at oklch(75% 0.11 137)
  brick3      at oklch(75% 0.11 307)
  brick4      at oklch(75% 0.11 7)
  gravity     at oklch(75% 0.11 177)
  portal      at oklch(75% 0.11 267)
}

theme terracotta {
  canvas      at oklch(95% 0.025 68)
  brand       at oklch(44% 0.13 262)
  warmth      at oklch(75% 0.03 68)
  readingGray at oklch(30% 0.015 52)
  dangerRef   at oklch(44% 0.14 25)
  successRef  at oklch(44% 0.13 148)
  var stepL   = -0.04
  var textL   = 0.22
  var mutedL  = 0.44
  var borderL = 0.56
  var focalL  = 0.24
  surface1    at oklch(91% 0.021 68)
  surface2    at oklch(87% 0.021 68)
  text        at oklch(22% 0.015 52)
  textMuted   at oklch(44% 0.015 52)
  border      at oklch(56% 0.015 52)
  link        at oklch(44% 0.13 262)
  accent      at oklch(44% 0.12 82)
  paddle      at oklch(24% 0.05 262)
  ball        at oklch(24% 0.04 82)
  brick1      at oklch(44% 0.11 297)
  brick2      at oklch(44% 0.11 357)
  brick3      at oklch(44% 0.11 167)
  brick4      at oklch(44% 0.11 227)
  gravity     at oklch(44% 0.11 37)
  portal      at oklch(44% 0.11 127)
  danger      at oklch(44% 0.14 25)
  success     at oklch(44% 0.13 148)
}

theme matcha {
  canvas      at oklch(95% 0.024 128)
  brand       at oklch(44% 0.13 332)
  warmth      at oklch(76% 0.028 128)
  readingGray at oklch(28% 0.015 132)
  dangerRef   at oklch(44% 0.14 25)
  successRef  at oklch(44% 0.13 148)
  var stepL   = -0.04
  var textL   = 0.22
  var mutedL  = 0.44
  var borderL = 0.56
  var focalL  = 0.24
  surface1    at oklch(91% 0.02 128)
  surface2    at oklch(87% 0.02 128)
  text        at oklch(22% 0.015 132)
  textMuted   at oklch(44% 0.015 132)
  border      at oklch(56% 0.015 132)
  link        at oklch(44% 0.13 332)
  accent      at oklch(44% 0.12 152)
  paddle      at oklch(24% 0.05 332)
  ball        at oklch(24% 0.04 152)
  brick1      at oklch(44% 0.11 7)
  brick2      at oklch(44% 0.11 67)
  brick3      at oklch(44% 0.11 237)
  brick4      at oklch(44% 0.11 297)
  gravity     at oklch(44% 0.11 107)
  portal      at oklch(44% 0.11 197)
  danger      at oklch(44% 0.14 25)
  success     at oklch(44% 0.13 148)
}

theme highContrast {
  canvas      at oklch(8% 0.005 260)
  brand       at oklch(78% 0.13 98)
  warmth      at oklch(24% 0.008 260)
  readingGray at oklch(96% 0.005 260)
  var textL   = 0.96
  var mutedL  = 0.80
  var borderL = 0.62
  var focalL  = 0.94
  accent      at oklch(78% 0.12 278)
  brick1      at oklch(78% 0.11 133)
  brick2      at oklch(78% 0.11 193)
  brick3      at oklch(78% 0.11 3)
  brick4      at oklch(78% 0.11 63)
  gravity     at oklch(78% 0.11 233)
  portal      at oklch(78% 0.11 323)
}

solver gauss-newton iterations 200 tolerance 1e-6`,

  preview: {
    html: `<h2>Chromatic Breakout</h2>
<p>Dynamic OKLab palette solved by ThemeCAD.</p>
<div class="card"><span class="chip b1"></span><span class="chip b2"></span><span class="chip b3"></span><span class="chip b4"></span></div>`,
    css: `body { margin: 0; padding: 20px; background: var(--color-canvas); color: var(--color-text); font: 14px/1.5 system-ui, sans-serif; }
.card { background: var(--color-surface-1); border: 1px solid var(--color-border); padding: 12px; border-radius: 8px; display: flex; gap: 8px; }
.chip { width: 32px; height: 18px; border-radius: 4px; display: inline-block; }
.b1 { background: var(--color-brick-1); } .b2 { background: var(--color-brick-2); } .b3 { background: var(--color-brick-3); } .b4 { background: var(--color-brick-4); }`,
  },
};
