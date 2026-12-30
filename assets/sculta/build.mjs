/*
 * Every GLB in public/models is generated from the Sculta-Pipe sources below.
 * Sculta is a tiny pure-Rust headless modeller for AI agents: https://github.com/wrong-nebula/sculta
 *
 *   node assets/sculta/build.mjs            rebuild every model
 *   node assets/sculta/build.mjs zombie     rebuild one
 *
 * Conventions (Sculta is Z-up, the GLB comes out Y-up):
 *  - creatures face -Y here, which is +Z in three.js; feet at z = 0
 *  - limbs are separate named parts with a pivot at the joint, so the game can swing them
 *  - held tools: the handle runs up Z, the grip is at the origin, blades point +X
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../public/models");

const WOOD = "wood=(0.36,0.2,0.09)";
const mats = `
def wd(m)=m | mat("wood",color=(0.36,0.2,0.09),roughness=0.8)
def dk(m)=m | mat("darkwood",color=(0.4,0.26,0.15),roughness=0.85)
def st(m)=m | mat("stone",color=(0.34,0.33,0.31),roughness=0.95)
def ir(m)=m | mat("iron",color=(0.55,0.58,0.62),metallic=0.85,roughness=0.32)
def ru(m)=m | mat("rust",color=(0.33,0.14,0.07),metallic=0.5,roughness=0.7)
def rp(m)=m | mat("rope",color=(0.62,0.5,0.28),roughness=1)
def cl(m)=m | mat("cloth",color=(0.72,0.68,0.56),roughness=1)
def rd(m)=m | mat("red",color=(0.55,0.03,0.025),roughness=0.6)
def gr(m)=m | mat("green",color=(0.09,0.22,0.06),roughness=0.8)
def lt(m)=m | mat("leather",color=(0.28,0.14,0.07),roughness=0.75)
`;

const haft = (len = 0.62) => `
handle = wd(cyl(0.02,${len},segs=10,at=(0,0,0.07)))
wrap = lt(cyl(0.026,0.15,segs=10,at=(0,0,-0.12)))
`;

const axeHead = (metal) => `
head = ${metal}(extrude2d([(-0.045,0.29),(0.02,0.285),(0.13,0.235),(0.165,0.33),(0.13,0.425),(0.02,0.375),(-0.045,0.37)],-0.018,0.018,plane="xz") | bevel(all,0.006))
tie = rp(torus(0.027,0.007,segs=12,rings=6,at=(0,0,0.3)))
tie2 = rp(torus(0.027,0.007,segs=12,rings=6,at=(0,0,0.36)))
`;

const pickHead = (metal) => `
head = ${metal}(tube([(-0.24,0,0.27),(-0.13,0,0.345),(0,0,0.37),(0.13,0,0.345),(0.24,0,0.27)],r=0.026))
boss = ${metal}(box(0.075,0.06,0.075,at=(0,0,0.365)) | bevel(all,0.01))
tie = rp(torus(0.028,0.007,segs=12,rings=6,at=(0,0,0.3)))
`;

/* a humanoid facing -Y, 1.75 m tall: hunched, torn clothes, open wounds */
const zombie = `
def skin(m)=m | mat("skin",color=(0.6,0.7,0.47),roughness=0.8)
def skin2(m)=m | mat("skin2",color=(0.45,0.55,0.38),roughness=0.85)
def shirt(m)=m | mat("shirt",color=(0.5,0.25,0.2),roughness=1)
def under(m)=m | mat("under",color=(0.72,0.68,0.58),roughness=1)
def pants(m)=m | mat("pants",color=(0.28,0.36,0.48),roughness=1)
def boot(m)=m | mat("boot",color=(0.22,0.15,0.09),roughness=0.9)
def hairm(m)=m | mat("hair",color=(0.14,0.1,0.07),roughness=1)
def gore(m)=m | mat("gore",color=(0.5,0.04,0.03),roughness=0.4)
def bone(m)=m | mat("bone",color=(0.88,0.84,0.7),roughness=0.6)
def eye(m)=m | mat("eye",color=(1,0.62,0.12),emissive=(1,0.42,0.02),roughness=0.4)

torso = shirt(loft([(0.92,[(-0.15,-0.09),(0.15,-0.09),(0.16,0.1),(-0.16,0.1)]),(1.12,[(-0.15,-0.12),(0.15,-0.12),(0.16,0.11),(-0.16,0.11)]),(1.34,[(-0.22,-0.17),(0.22,-0.17),(0.22,0.11),(-0.22,0.11)]),(1.48,[(-0.26,-0.17),(0.26,-0.17),(0.25,0.09),(-0.25,0.09)]),(1.55,[(-0.11,-0.13),(0.11,-0.13),(0.1,0.05),(-0.1,0.05)])]) | bevel(vertical,0.055,segs=3))
hips = pants(box(0.32,0.21,0.17,at=(0,0.005,0.88)) | bevel(all,0.05,segs=2))
belt = boot(box(0.33,0.225,0.045,at=(0,0.005,0.95)) | bevel(all,0.012))
placket = under(extrude2d([(-0.07,1.53),(0.07,1.53),(0.012,1.27),(-0.012,1.27)],-0.182,-0.164,plane="xz"))
tatter = shirt([extrude2d([(x-0.035,0.97),(x+0.035,0.97),(x+0.008,0.84-(i%2)*0.05)],-0.112,-0.096,plane="xz") for (i,x) in [(0,-0.11),(1,-0.03),(2,0.06),(3,0.12)]])
wound = gore(ellipsoid(0.075,0.03,0.095,segs=16,at=(0.085,-0.142,1.2)))
ribs = bone([tube([(0.035,-0.163,1.2+i*0.042),(0.09,-0.18,1.21+i*0.042),(0.14,-0.158,1.195+i*0.042)],r=0.009) for i in range(3)])
shoulders = shirt([sphere(0.092,segs=12,at=(x,-0.02,1.44)) for x in [-0.245,0.245]])
spine = skin2([sphere(0.03,segs=8,at=(0,0.115,1.2+i*0.08)) for i in range(4)])

head = skin(ellipsoid(0.115,0.128,0.142,segs=16,at=(0,-0.09,1.665))) | pivot((0,-0.03,1.54))
neck = skin2(tube([(0,-0.02,1.5),(0,-0.07,1.6)],r=0.055))
brow = skin2(tube([(-0.085,-0.19,1.71),(0,-0.217,1.718),(0.085,-0.19,1.71)],r=0.018))
nose = skin2(cone(0.022,0.006,0.055,segs=8,at=(0,-0.222,1.665),rot=(25,0,0)))
socket = hairm([sphere(0.031,segs=10,at=(x,-0.188,1.682)) for x in [-0.045,0.045]])
eyeL = eye(sphere(0.017,segs=10,at=(-0.045,-0.216,1.682)))
eyeR = eye(sphere(0.017,segs=10,at=(0.045,-0.216,1.682)))
mouth = gore(ellipsoid(0.05,0.025,0.028,segs=16,at=(0,-0.198,1.605)))
teeth = bone([box(0.014,0.012,0.022,at=(x,-0.22,1.622-(i%2)*0.033)) for (i,x) in [(0,-0.026),(1,-0.009),(2,0.009),(3,0.026)]])
jaw = skin(ellipsoid(0.072,0.065,0.032,segs=16,at=(0.006,-0.14,1.566)))
ears = skin2([ellipsoid(0.018,0.032,0.045,segs=16,at=(x,-0.075,1.67)) for x in [-0.116,0.116]])
hair = hairm(ellipsoid(0.122,0.13,0.085,segs=16,at=(0,-0.065,1.748)))
locks = hairm([tube([(x,-0.03,1.77),(x*1.35,0.04,1.68),(x*1.3,0.06,1.6)],r=0.022) for x in [-0.08,-0.03,0.03,0.08]])

armL = shirt(tube([(-0.26,-0.02,1.44),(-0.33,-0.05,1.19)],r=0.066)) | pivot((-0.26,-0.02,1.44))
elbowL = skin2(sphere(0.05,segs=10,at=(-0.33,-0.05,1.18)))
foreL = skin(loft([(0.0,[(-0.045,-0.04),(0.045,-0.04),(0.045,0.04),(-0.045,0.04)]),(0.29,[(-0.028,-0.025),(0.028,-0.025),(0.028,0.025),(-0.028,0.025)])]) | bevel(vertical,0.015,segs=2) | rot(108,0,0) | move(-0.32,-0.05,1.18))
handL = skin2(ellipsoid(0.038,0.05,0.026,segs=16,at=(-0.32,-0.36,1.08)))
fingersL = skin([tube([(-0.32+i*0.022,-0.39,1.08),(-0.32+i*0.03,-0.44,1.065),(-0.32+i*0.03,-0.465,1.025)],r=0.01) for i in [-1,0,1]])
armR = shirt(tube([(0.26,-0.02,1.44),(0.34,-0.07,1.23)],r=0.066)) | pivot((0.26,-0.02,1.44))
elbowR = bone(sphere(0.042,segs=10,at=(0.34,-0.07,1.22)))
foreR = skin(loft([(0.0,[(-0.045,-0.04),(0.045,-0.04),(0.045,0.04),(-0.045,0.04)]),(0.29,[(-0.028,-0.025),(0.028,-0.025),(0.028,0.025),(-0.028,0.025)])]) | bevel(vertical,0.015,segs=2) | rot(96,0,0) | move(0.33,-0.07,1.22))
handR = skin2(ellipsoid(0.038,0.05,0.026,segs=16,at=(0.33,-0.39,1.19)))
fingersR = skin([tube([(0.33+i*0.022,-0.42,1.19),(0.33+i*0.03,-0.47,1.18),(0.33+i*0.03,-0.5,1.14)],r=0.01) for i in [-1,0,1]])
armwound = gore(torus(0.045,0.013,segs=12,rings=6,at=(0.335,-0.17,1.21),rot=(96,0,0)))

legL = pants(tube([(-0.095,0.0,0.88),(-0.115,-0.05,0.49)],r=0.08)) | pivot((-0.095,0,0.88))
kneeL = pants(sphere(0.074,segs=12,at=(-0.115,-0.05,0.48)))
shinL = pants(tube([(-0.115,-0.05,0.48),(-0.12,0.005,0.11)],r=0.062))
footL = boot(box(0.125,0.25,0.11,at=(-0.12,-0.045,0.055)) | bevel(all,0.04,segs=2))
legR = pants(tube([(0.095,0.0,0.88),(0.12,-0.04,0.49)],r=0.08)) | pivot((0.095,0,0.88))
kneeR = skin(sphere(0.064,segs=12,at=(0.12,-0.04,0.48)))
shinR = skin2(tube([(0.12,-0.04,0.48),(0.12,0.005,0.25)],r=0.046))
sockR = pants(tube([(0.12,0,0.28),(0.12,0.005,0.11)],r=0.058))
footR = boot(box(0.125,0.25,0.11,at=(0.12,-0.045,0.055)) | bevel(all,0.04,segs=2))
`;

/* grey wolf facing -Y */
const wolf = `
def fur(m)=m | mat("fur",color=(0.45,0.42,0.38),roughness=1)
def pale(m)=m | mat("pale",color=(0.74,0.69,0.6),roughness=1)
def black(m)=m | mat("black",color=(0.1,0.08,0.07),roughness=0.6)
def eye(m)=m | mat("eye",color=(1,0.7,0.1),emissive=(0.9,0.55,0.02))
body = fur(ellipsoid(0.19,0.42,0.21,segs=16,at=(0,0.05,0.62)))
chest = pale(ellipsoid(0.165,0.21,0.22,segs=16,at=(0,-0.2,0.6)))
ruff = fur(ellipsoid(0.17,0.17,0.2,segs=16,at=(0,-0.3,0.72)))
head = fur(ellipsoid(0.135,0.15,0.125,segs=16,at=(0,-0.48,0.86))) | pivot((0,-0.33,0.74))
muzzle = pale(loft([(0.0,[(-0.07,-0.05),(0.07,-0.05),(0.07,0.04),(-0.07,0.04)]),(0.2,[(-0.035,-0.03),(0.035,-0.03),(0.035,0.02),(-0.035,0.02)])]) | rot(90,0,0) | move(0,-0.56,0.835) | bevel(all,0.012))
nose = black(sphere(0.032,segs=8,at=(0,-0.775,0.85)))
earL = fur(cone(0.052,0.004,0.14,segs=8,at=(-0.075,-0.44,1.01),rot=(0,-14,0)))
earR = fur(cone(0.052,0.004,0.14,segs=8,at=(0.075,-0.44,1.01),rot=(0,14,0)))
eyeL = eye(sphere(0.019,segs=8,at=(-0.058,-0.61,0.895)))
eyeR = eye(sphere(0.019,segs=8,at=(0.058,-0.61,0.895)))
legFL = fur(tube([(-0.11,-0.24,0.62),(-0.12,-0.21,0.3),(-0.12,-0.26,0.04)],r=0.048)) | pivot((-0.11,-0.24,0.62))
legFR = fur(tube([(0.11,-0.24,0.62),(0.12,-0.21,0.3),(0.12,-0.26,0.04)],r=0.048)) | pivot((0.11,-0.24,0.62))
legBL = fur(tube([(-0.12,0.34,0.62),(-0.13,0.46,0.34),(-0.12,0.39,0.04)],r=0.052)) | pivot((-0.12,0.34,0.62))
legBR = fur(tube([(0.12,0.34,0.62),(0.13,0.46,0.34),(0.12,0.39,0.04)],r=0.052)) | pivot((0.12,0.34,0.62))
tail = fur(tube([(0,0.42,0.7),(0,0.62,0.66),(0,0.78,0.5)],r=0.062)) | pivot((0,0.42,0.7))
def dark(m)=m | mat("dark",color=(0.24,0.22,0.2),roughness=1)
def bone(m)=m | mat("bone",color=(0.9,0.86,0.72),roughness=0.6)
mane = dark([cone(0.05,0.003,0.16,segs=6,at=(0,-0.3+i*0.1,0.9-i*0.022),rot=(-50,0,0)) for i in range(6)])
saddle = dark(ellipsoid(0.14,0.34,0.11,segs=16,at=(0,0.08,0.75)))
fangs = bone([cone(0.012,0.001,0.05,segs=6,at=(x,-0.72,0.785),rot=(180,0,0)) for x in [-0.025,0.025]])
paws = dark([ellipsoid(0.06,0.085,0.035,segs=16,at=(x,y,0.035)) for (x,y) in [(-0.12,-0.29),(0.12,-0.29),(-0.12,0.36),(0.12,0.36)]])
`;

const MODELS = {
  zombie: { code: zombie, scene: true },
  wolf: { code: wolf, scene: true },

  /* held gear */
  axe_stone: { code: mats + haft() + axeHead("st"), scene: true },
  axe_iron: { code: mats + haft() + axeHead("ir"), scene: true },
  pick_stone: { code: mats + haft() + pickHead("st"), scene: true },
  pick_iron: { code: mats + haft() + pickHead("ir"), scene: true },
  spear: {
    scene: true,
    code: mats + `
shaft = wd(cyl(0.019,1.35,segs=10,at=(0,0,0.28)))
tip = st(loft([(0.95,[(-0.04,0),(0,-0.016),(0.04,0),(0,0.016)]),(1.03,[(-0.055,0),(0,-0.018),(0.055,0),(0,0.018)]),(1.19,[(-0.003,0),(0,-0.003),(0.003,0),(0,0.003)])]))
tie = rp(cyl(0.027,0.09,segs=10,at=(0,0,0.94)))
wrap = lt(cyl(0.025,0.16,segs=10,at=(0,0,-0.08)))
`,
  },
  machete: {
    scene: true,
    code: mats + `
grip = dk(cyl(0.024,0.18,segs=10,at=(0,0,-0.09)))
guard = ru(box(0.09,0.035,0.022,at=(0,0,0.01)) | bevel(all,0.005))
blade = ir(extrude2d([(-0.03,0.015),(0.028,0.015),(0.05,0.3),(0.09,0.45),(0.055,0.56),(-0.012,0.5),(-0.03,0.3)],-0.007,0.007,plane="xz") | bevel(all,0.003))
wrap = lt(torus(0.025,0.007,segs=10,rings=6,at=(0,0,-0.17)))
`,
  },
  bow: {
    scene: true,
    code: mats + `
limbs = wd(tube([(-0.1,0,-0.55),(0.02,0,-0.38),(0.07,0,-0.18),(0.035,0,0),(0.07,0,0.18),(0.02,0,0.38),(-0.1,0,0.55)],r=0.017))
grip = lt(cyl(0.026,0.14,segs=10,at=(0.037,0,0)))
string = cl(tube([(-0.1,0,-0.55),(-0.105,0,0),(-0.1,0,0.55)],r=0.003))
`,
  },
  arrow: {
    scene: true,
    code: mats + `
shaft = wd(cyl(0.008,0.7,segs=8))
tip = ir(cone(0.026,0.001,0.09,segs=4,at=(0,0,0.39)))
f1 = rd(box(0.07,0.004,0.11,at=(0,0,-0.3)))
f2 = rd(box(0.004,0.07,0.11,at=(0,0,-0.3)))
`,
  },

  rifle: {
    scene: true,
    code: mats + `
stock = wd(extrude2d([(0.1,0.035),(-0.1,0.02),(-0.34,0.01),(-0.36,-0.14),(-0.3,-0.145),(-0.08,-0.06),(0.1,-0.035)],-0.024,0.024,plane="yz") | bevel(all,0.01))
receiver = ir(box(0.05,0.22,0.065,at=(0,0.17,0.02)) | bevel(all,0.01))
fore = wd(box(0.052,0.27,0.042,at=(0,0.4,0.0)) | bevel(all,0.012))
barrel = ir(cyl(0.015,0.56,segs=12,axis=y,at=(0,0.56,0.035)))
muzzle = ru(cyl(0.021,0.05,segs=12,axis=y,at=(0,0.83,0.035)))
sight = dk(box(0.008,0.018,0.035,at=(0,0.8,0.062)))
bolt = ir(tube([(0.02,0.12,0.04),(0.075,0.12,0.02),(0.085,0.12,-0.01)],r=0.01))
grip = dk(box(0.034,0.05,0.13,at=(0,0.0,-0.085),rot=(-14,0,0)) | bevel(all,0.012))
guard = ir(tube([(0,0.035,-0.03),(0,0.06,-0.075),(0,0.13,-0.07),(0,0.15,-0.015)],r=0.007))
`,
  },
  bullet: {
    scene: true,
    code: mats + `
def brass(m)=m | mat("brass",color=(0.85,0.62,0.2),metallic=0.8,roughness=0.3)
cases = brass([cyl(0.055,0.24,segs=14,at=(x,y,0.12)) for (x,y) in [(-0.11,0),(0.03,-0.05),(0.15,0.06)]])
tips = ru([cone(0.052,0.008,0.13,segs=14,at=(x,y,0.305)) for (x,y) in [(-0.11,0),(0.03,-0.05),(0.15,0.06)]])
`,
  },

  /* resources and supplies (dropped loot and inventory icons) */
  log: {
    scene: true,
    code: mats + `
a = dk(cyl(0.12,0.62,segs=14,axis=x,at=(0,0,0.12)))
ea = wd(cyl(0.1,0.64,segs=14,axis=x,at=(0,0,0.12)))
ring = dk(torus(0.055,0.008,segs=14,rings=6,at=(0.322,0,0.12),rot=(0,90,0)))
b = dk(cyl(0.085,0.5,segs=12,axis=x,at=(0.02,-0.19,0.085)))
eb = wd(cyl(0.07,0.52,segs=12,axis=x,at=(0.02,-0.19,0.085)))
`,
  },
  plank: {
    scene: true,
    code: mats + `
a = wd(box(0.7,0.17,0.045,at=(0,0,0.02)) | bevel(all,0.008))
b = wd(box(0.7,0.17,0.045,at=(0.03,0.02,0.075),rot=(0,0,8)) | bevel(all,0.008))
c = wd(box(0.7,0.17,0.045,at=(-0.02,-0.01,0.13),rot=(0,0,-6)) | bevel(all,0.008))
`,
  },
  stone: {
    scene: true,
    code: mats + `
a = st(icosphere(0.17,subdiv=1,at=(-0.06,0,0.12)) | deform("noise",amount=0.04,scale=6,seed=2))
b = st(icosphere(0.12,subdiv=1,at=(0.17,-0.05,0.08)) | deform("noise",amount=0.03,scale=8,seed=5))
c = st(icosphere(0.09,subdiv=1,at=(0.05,0.14,0.06)) | deform("noise",amount=0.02,scale=8,seed=9))
`,
  },
  iron: {
    scene: true,
    code: mats + `
def ingot(z,x,a)=loft([(z,[(-0.2,-0.08),(0.2,-0.08),(0.2,0.08),(-0.2,0.08)]),(z+0.09,[(-0.15,-0.05),(0.15,-0.05),(0.15,0.05),(-0.15,0.05)])]) | move(x,0,0)
a = ir(ingot(0,-0.1,0) | move(0,-0.11,0))
b = ir(ingot(0,0.06,0) | move(0,0.11,0))
c = ir(ingot(0.095,-0.02,0))
`,
  },
  fiber: {
    scene: true,
    code: mats + `
blades = gr([tube([(i*0.03-0.1,0,0),(i*0.042-0.14,(i%3)*0.03-0.03,0.25),(i*0.075-0.26,(i%2)*0.08-0.04,0.42)],r=0.012) for i in range(8)])
tie = rp(torus(0.12,0.022,segs=16,rings=8,at=(0,0,0.14)))
`,
  },
  rope: {
    scene: true,
    code: mats + `
a = rp(torus(0.2,0.035,segs=24,rings=8,at=(0,0,0.035)))
b = rp(torus(0.18,0.035,segs=24,rings=8,at=(0.015,0.01,0.095),rot=(4,3,0)))
c = rp(torus(0.16,0.035,segs=24,rings=8,at=(-0.01,0,0.15),rot=(-3,5,0)))
end = rp(tube([(0.16,0,0.15),(0.26,-0.1,0.1),(0.3,-0.2,0.03)],r=0.033))
`,
  },
  berry: {
    scene: true,
    code: mats + `
balls = rd([sphere(0.075,segs=12,at=p) for p in [(0,0,0.08),(0.13,0.03,0.08),(-0.11,0.06,0.075),(0.04,-0.12,0.07),(0.04,0.04,0.19),(-0.06,-0.04,0.17)]])
leaf = gr(ellipsoid(0.11,0.055,0.012,at=(-0.02,0.02,0.27),rot=(0,-18,30)))
stem = dk(cyl(0.012,0.1,segs=8,at=(0.02,0.01,0.28)))
`,
  },
  mushroom: {
    scene: true,
    code: mats + `
s1 = cl(cyl(0.05,0.22,segs=12,at=(-0.05,0,0.11)))
c1 = lt(ellipsoid(0.15,0.15,0.085,at=(-0.05,0,0.24)))
s2 = cl(cyl(0.035,0.13,segs=10,at=(0.14,-0.05,0.065)))
c2 = lt(ellipsoid(0.09,0.09,0.055,at=(0.14,-0.05,0.14)))
`,
  },
  fish: {
    scene: true,
    code: mats + `
def skin(m)=m | mat("scales",color=(0.2,0.33,0.36),metallic=0.5,roughness=0.35)
body = skin(ellipsoid(0.27,0.06,0.11,at=(0,0,0.13)))
tail = skin(extrude2d([(-0.22,0.13),(-0.39,0.24),(-0.34,0.13),(-0.39,0.02)],-0.012,0.012,plane="xz"))
fin = skin(extrude2d([(-0.05,0.22),(0.07,0.22),(-0.08,0.31)],-0.008,0.008,plane="xz"))
eye = dk(sphere(0.022,segs=8,at=(0.18,-0.05,0.155)))
`,
  },
  meal: {
    scene: true,
    code: mats + `
bowl = wd(revolve([(0,0),(0.13,0),(0.24,0.12),(0.215,0.13),(0.12,0.035),(0,0.035)],segs=24))
stew = lt(cyl(0.19,0.02,segs=24,at=(0,0,0.085)))
m1 = rd(sphere(0.045,segs=8,at=(0.07,0.03,0.1)))
m2 = cl(sphere(0.05,segs=8,at=(-0.06,0.05,0.095)))
m3 = gr(sphere(0.035,segs=8,at=(-0.02,-0.08,0.1)))
spoon = dk(tube([(0.05,-0.02,0.1),(0.18,-0.1,0.19),(0.3,-0.17,0.23)],r=0.013))
`,
  },
  meat: {
    scene: true,
    code: mats + `
def flesh(m)=m | mat("flesh",color=(0.5,0.07,0.06),roughness=0.5)
a = flesh(ellipsoid(0.22,0.15,0.08,at=(0,0,0.08)))
fat = cl(torus(0.13,0.018,segs=20,rings=6,at=(0.02,0,0.14)))
bone = cl(tube([(-0.16,0,0.09),(-0.34,0,0.11)],r=0.028))
knob = cl(sphere(0.042,segs=10,at=(-0.35,0,0.11)))
`,
  },
  hide: {
    scene: true,
    code: mats + `
pelt = lt(extrude2d([(-0.3,-0.2),(-0.14,-0.13),(0,-0.22),(0.14,-0.13),(0.3,-0.21),(0.23,-0.02),(0.34,0.17),(0.16,0.13),(0,0.27),(-0.15,0.13),(-0.33,0.18),(-0.22,-0.02)],0,0.03) | bevel(all,0.008))
spine = dk(tube([(0,-0.16,0.035),(0,0.2,0.035)],r=0.018))
`,
  },
  cloth: {
    scene: true,
    code: mats + `
a = cl(box(0.44,0.3,0.06,at=(0,0,0.03)) | bevel(all,0.025,segs=2))
b = cl(box(0.4,0.27,0.06,at=(0.015,0.01,0.095),rot=(0,0,5)) | bevel(all,0.025,segs=2))
band = rd(box(0.07,0.31,0.14,at=(0.02,0,0.065)))
`,
  },
  scrap: {
    scene: true,
    code: mats + `
g = ru(gear(12,m=0.028,h=0.045,bore=0.07) | move(-0.04,0,0.03))
p = ir(pipe(0.065,0.045,0.34,at=(0.12,-0.03,0.11),rot=(0,72,25)))
s = ru(box(0.3,0.1,0.02,at=(0.02,0.14,0.09),rot=(12,14,-20)))
`,
  },
  bandage: {
    scene: true,
    code: mats + `
roll = cl(cyl(0.14,0.2,segs=24,at=(0,0,0.1)))
core = dk(cyl(0.045,0.205,segs=16,at=(0,0,0.1)))
tail = cl(box(0.22,0.012,0.19,at=(0.1,-0.14,0.1)))
mark = rd(box(0.09,0.014,0.03,at=(0.1,-0.148,0.1)))
mark2 = rd(box(0.03,0.014,0.09,at=(0.1,-0.148,0.1)))
`,
  },
  medkit: {
    scene: true,
    code: mats + `
case = rd(box(0.46,0.18,0.32,at=(0,0,0.16)) | bevel(all,0.035,segs=2))
h = cl(box(0.16,0.015,0.05,at=(0,-0.092,0.16)))
v = cl(box(0.05,0.015,0.16,at=(0,-0.092,0.16)))
grip = dk(tube([(-0.09,0,0.31),(-0.07,0,0.39),(0.07,0,0.39),(0.09,0,0.31)],r=0.018))
`,
  },
  vest: {
    scene: true,
    code: mats + `
body = lt(extrude2d([(-0.24,0),(0.24,0),(0.25,0.34),(0.17,0.4),(0.2,0.56),(0.09,0.58),(0,0.45),(-0.09,0.58),(-0.2,0.56),(-0.17,0.4),(-0.25,0.34)],-0.07,0.07,plane="xz") | bevel(all,0.02))
belt = dk(box(0.51,0.16,0.055,at=(0,0,0.11)))
buckle = ir(box(0.085,0.03,0.07,at=(0,-0.085,0.11)))
`,
  },

  /* world props */
  supply_crate: {
    scene: true,
    code: mats + `
def olive(m)=m | mat("olive",color=(0.09,0.13,0.05),roughness=0.75)
body = olive(box(1.1,0.75,0.7,at=(0,0,0.37)) | bevel(all,0.04))
lid = olive(box(1.16,0.81,0.14,at=(0,0,0.77)) | bevel(all,0.035))
s1 = ir(box(0.09,0.83,0.9,at=(-0.34,0,0.43)))
s2 = ir(box(0.09,0.83,0.9,at=(0.34,0,0.43)))
h = cl(box(0.3,0.02,0.09,at=(0,-0.385,0.42)))
v = cl(box(0.09,0.02,0.3,at=(0,-0.385,0.42)))
`,
  },
  backpack: {
    scene: true,
    code: mats + `
def canvas(m)=m | mat("canvas",color=(0.24,0.2,0.09),roughness=1)
body = canvas(box(0.46,0.28,0.54,at=(0,0,0.28)) | bevel(all,0.1,segs=2))
flap = lt(box(0.47,0.3,0.14,at=(0,-0.005,0.52)) | bevel(all,0.055,segs=2))
pocket = canvas(box(0.3,0.1,0.22,at=(0,-0.16,0.2)) | bevel(all,0.04,segs=2))
roll = cl(cyl(0.085,0.5,segs=14,axis=x,at=(0,0.02,0.66)))
b1 = dk(box(0.05,0.32,0.3,at=(-0.12,-0.01,0.42)))
b2 = dk(box(0.05,0.32,0.3,at=(0.12,-0.01,0.42)))
`,
  },
  spikes: {
    scene: true,
    code: mats + `
base = dk(box(1.9,0.16,0.14,at=(0,0.16,0.07)) | bevel(all,0.02))
base2 = dk(box(1.9,0.16,0.14,at=(0,-0.16,0.07)) | bevel(all,0.02))
stakes = wd([cone(0.055,0.004,0.85,segs=8,at=(i*0.3-0.75,(i%2)*0.28-0.14,0.36),rot=((i%2)*-64+32,0,0)) for i in range(6)])
tips = ir([cone(0.022,0.002,0.13,segs=8,at=(i*0.3-0.75,(i%2)*0.69-0.345,0.69),rot=((i%2)*-64+32,0,0)) for i in range(6)])
`,
  },
  camp: {
    scene: true,
    code: mats + `
def tarp(m)=m | mat("tarp",color=(0.11,0.17,0.19),roughness=1,double_sided=true)
left = tarp(sheet([[(-1.1,-0.9,0),(-1.1,0.9,0)],[(0,-0.9,1.25),(0,0.9,1.25)]],t=0.035))
right = tarp(sheet([[(0,-0.9,1.25),(0,0.9,1.25)],[(1.1,-0.9,0),(1.1,0.9,0)]],t=0.035))
ridge = dk(cyl(0.035,2.15,segs=8,axis=y,at=(0,0,1.27)))
p1 = dk(cyl(0.04,1.3,segs=8,at=(0,-1.02,0.65)))
p2 = dk(cyl(0.04,1.3,segs=8,at=(0,1.02,0.65)))
box1 = wd(box(0.55,0.4,0.36,at=(1.45,-0.5,0.18),rot=(0,0,20)) | bevel(all,0.02))
barrel = ru(cyl(0.27,0.75,segs=16,at=(-1.55,0.3,0.375)))
hoop = ir(torus(0.272,0.018,segs=20,rings=6,at=(-1.55,0.3,0.56)))
`,
  },
};

const only = process.argv[2];
mkdirSync(OUT, { recursive: true });
let failed = 0;
for (const [name, { code, scene }] of Object.entries(MODELS)) {
  if (only && only !== name) continue;
  const src = join(tmpdir(), `${name}.sculta`);
  writeFileSync(src, code);
  const out = join(OUT, `${name}.glb`);
  try {
    execFileSync("npx", ["-y", "sculta-3d@0.6.0", "eval", "--out", out, ...(scene ? ["--scene"] : []), src], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    console.log(`ok   ${name.padEnd(14)} ${(statSync(out).size / 1024).toFixed(1)} KB`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${e.stdout}\n${e.stderr}`);
  }
  rmSync(src, { force: true });
}
process.exit(failed ? 1 : 0);
