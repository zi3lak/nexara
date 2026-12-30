// Higgsfield Motion Guide, extended version
// Renders a gray-box previz from a .shots file, so a video model can follow
// your exact camera moves and cuts. One file, no libraries, CPU only.
//
// Build:  c++ -O2 -std=c++17 -pthread src/motionguide.cpp -o motionguide
// Use:    motionguide film.shots --plan            (print the shot table)
//         motionguide film.shots --check 0.10      (how close the camera gets to every object)
//         motionguide film.shots --frame 12 a.ppm  (one frame as an image)
//         motionguide film.shots | ffmpeg -f rawvideo -pix_fmt rgb24 -s 1280x720 -r 24 -i - guide.mp4

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

struct V3 { double x = 0, y = 0, z = 0; };
static V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V3 operator*(V3 a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static double dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static double len(V3 a) { return std::sqrt(dot(a, a)); }
static V3 unit(V3 a) { double l = len(a); return l > 0 ? a * (1.0 / l) : a; }
static double mix(double a, double b, double t) { return a + (b - a) * t; }
static V3 mix(V3 a, V3 b, double t) { return {mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)}; }
static const double PI = 3.14159265358979323846;

struct M3 { V3 r0{1, 0, 0}, r1{0, 1, 0}, r2{0, 0, 1}; };  // rows of a rotation matrix
static V3 operator*(const M3& m, V3 p) { return {dot(m.r0, p), dot(m.r1, p), dot(m.r2, p)}; }
static V3 back(const M3& m, V3 p) { return m.r0 * p.x + m.r1 * p.y + m.r2 * p.z; }  // inverse rotation
static M3 operator*(const M3& a, const M3& b) {
  auto row = [&](V3 r) { return b.r0 * r.x + b.r1 * r.y + b.r2 * r.z; };
  return {row(a.r0), row(a.r1), row(a.r2)};
}
static M3 rotY(double deg) { double a = deg * PI / 180, c = std::cos(a), s = std::sin(a); return {{c, 0, s}, {0, 1, 0}, {-s, 0, c}}; }
static M3 rotX(double deg) { double a = deg * PI / 180, c = std::cos(a), s = std::sin(a); return {{1, 0, 0}, {0, c, -s}, {0, s, c}}; }   // + tips the top toward +z
static M3 rotZ(double deg) { double a = deg * PI / 180, c = std::cos(a), s = std::sin(a); return {{c, s, 0}, {-s, c, 0}, {0, 0, 1}}; }   // + tips the top toward +x

[[noreturn]] static void fail(const std::string& msg, int line = 0) {
  if (line) std::fprintf(stderr, "Line %d: %s\n", line, msg.c_str());
  else std::fprintf(stderr, "%s\n", msg.c_str());
  std::exit(1);
}

static double eased(const std::string& e, double t) {
  if (e == "linear") return t;
  if (e == "in") return t * t;
  if (e == "out") return 1 - (1 - t) * (1 - t);
  return t * t * (3 - 2 * t);  // inout
}

// A value that changes over one shot. One point = constant, two = start -> end,
// three or more = a smooth path that passes exactly through every point.
struct Track {
  std::vector<V3> v;
  std::vector<double> t;   // seconds inside the shot, one per point
  bool timed = false;      // the file gave @seconds
  std::string ease;        // empty = use the shot's ease
  int line = 0;
  bool set() const { return !v.empty(); }

  static double slope(double h0, double h1, double d0, double d1) {  // never overshoots
    if (d0 * d1 <= 0) return 0;
    double w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / d0 + w1 / d1);
  }
  V3 at(double sec, const std::string& shotEase) const {
    size_t n = v.size();
    if (n == 1 || sec <= t[0]) return v[0];
    if (sec >= t[n - 1]) return v[n - 1];
    const std::string& e = ease.empty() ? shotEase : ease;
    if (n == 2) return mix(v[0], v[1], eased(e, (sec - t[0]) / (t[1] - t[0])));
    size_t i = 0;
    while (sec > t[i + 1]) ++i;
    double h = t[i + 1] - t[i], u = (sec - t[i]) / h;
    if (e == "linear") return mix(v[i], v[i + 1], u);
    auto axis = [&](double V3::*c) {
      auto d = [&](size_t k) { return (v[k + 1].*c - v[k].*c) / (t[k + 1] - t[k]); };
      auto m = [&](size_t k) {
        if (k == 0) return e == "out" ? d(0) : 0.0;
        if (k == n - 1) return e == "in" ? d(n - 2) : 0.0;
        return slope(t[k] - t[k - 1], t[k + 1] - t[k], d(k - 1), d(k));
      };
      double u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * v[i].*c + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * v[i + 1].*c + (u3 - u2) * h * m(i + 1);
    };
    return {axis(&V3::x), axis(&V3::y), axis(&V3::z)};
  }
};

enum Kind { BOX, BALL, CYL };
struct Pose { V3 pos; double turn = 0, pitch = 0, roll = 0; };

struct Thing {          // a gray stand-in for a product, a person or a set piece
  std::string name;
  Kind kind = BOX;
  Pose rest;            // box, cyl: center of the bottom face. ball: center.
  V3 size{1, 1, 1};     // box: width, height, depth. ball: x = radius. cyl: x = radius, y = height.
  V3 pivot;             // pitch and roll turn around this point, measured from the position point
  double gray = 0.6;
  int group = -1;
};
struct Group { std::string name; Pose rest; V3 pivot; };  // rest.pos = the group's own position point

struct Solid {          // one thing, placed for one frame
  Kind kind; V3 center, half; double radius, bound, gray; M3 rot; bool turned; const Thing* thing;
};

struct Shot {
  std::string name, ease = "inout", lookAt, follow;
  double seconds = 2, startTime = 0;
  int firstFrame = 0, frames = 0, line = 0;
  Track lens, cam, look, angle, radius, height;
  bool orbit = false;
  std::map<std::string, Track> moves, turns, pitches, rolls;
  std::map<std::string, Pose> begin;   // poses at the first frame
};

struct Film {
  int w = 1280, h = 720, fps = 24, smooth = 1;
  double ground = 0.42, sky = 0.78, fog = 0.012, tile = 1;
  bool keep = false;
  V3 sun = unit({-0.5, 0.8, 0.35});
  std::vector<Thing> things;
  std::vector<Group> groups;
  std::vector<Shot> shots;
  int totalFrames = 0;
  bool known(const std::string& n) const {
    for (auto& t : things) if (t.name == n) return true;
    for (auto& g : groups) if (g.name == n) return true;
    return false;
  }
};

typedef std::vector<std::string> Words;
static double number(const Words& t, size_t i, int line) {
  if (i >= t.size()) fail("missing number after '" + t.back() + "'", line);
  char* end = nullptr;
  double d = std::strtod(t[i].c_str(), &end);
  if (end == t[i].c_str() || *end || !std::isfinite(d)) fail("expected a number, found '" + t[i] + "'", line);
  return d;
}
static V3 point(const Words& t, size_t i, int line) { return {number(t, i, line), number(t, i + 1, line), number(t, i + 2, line)}; }
static const std::string& word(const Words& t, size_t i, int line) { if (i >= t.size()) fail("'" + t[0] + "' needs more words", line); return t[i]; }
static void only(const Words& t, size_t most, int line) { if (t.size() > most) fail("don't understand '" + t[most] + "' here", line); }
static void checkEase(const std::string& e, int line) {
  if (e != "linear" && e != "in" && e != "out" && e != "inout") fail("ease must be linear, in, out or inout, not '" + e + "'", line);
}

// Reads "a", "a -> b -> c", "a @0 -> b @1.5", each a = 1 or 3 numbers, then an optional "ease in".
static Track track(const Words& t, size_t i, int n, int line) {
  Track r; r.line = line;
  size_t stamps = 0;
  while (true) {
    if (n == 3) { r.v.push_back(point(t, i, line)); i += 3; }
    else { r.v.push_back({number(t, i, line), 0, 0}); i += 1; }
    if (i < t.size() && t[i][0] == '@') {
      Words s{t[i].substr(1)};
      r.t.push_back(number(s, 0, line)); ++stamps; ++i;
    }
    if (i < t.size() && t[i] == "->") { ++i; continue; }
    break;
  }
  if (i < t.size() && t[i] == "ease") { r.ease = word(t, i + 1, line); checkEase(r.ease, line); i += 2; }
  only(t, i, line);
  if (stamps && stamps != r.v.size()) fail("give every point an @time, or none of them", line);
  r.timed = stamps > 0;
  for (size_t k = 1; k < r.t.size(); ++k) if (r.t[k] <= r.t[k - 1]) fail("@times must go up", line);
  return r;
}
static void setTimes(Track& r, double seconds) {
  if (!r.set()) return;
  if (r.timed) {
    if (r.t.front() < 0 || r.t.back() > seconds + 1e-6) fail("an @time is outside the shot, which is " + std::to_string(seconds) + " seconds long", r.line);
    return;
  }
  r.t.clear();
  for (size_t k = 0; k < r.v.size(); ++k) r.t.push_back(r.v.size() > 1 ? seconds * k / (r.v.size() - 1) : 0);
}

static Pose poseAt(const Shot& s, const std::string& name, double sec) {
  Pose p = s.begin.at(name);
  auto a = s.moves.find(name);   if (a != s.moves.end()) p.pos = a->second.at(sec, s.ease);
  auto b = s.turns.find(name);   if (b != s.turns.end()) p.turn = b->second.at(sec, s.ease).x;
  auto c = s.pitches.find(name); if (c != s.pitches.end()) p.pitch = c->second.at(sec, s.ease).x;
  auto d = s.rolls.find(name);   if (d != s.rolls.end()) p.roll = d->second.at(sec, s.ease).x;
  return p;
}

static Film load(const std::string& path) {
  std::ifstream in(path);
  if (!in) fail("Can't open " + path);
  Film f;
  Shot* cur = nullptr;
  std::string raw;
  int line = 0;
  auto fresh = [&](const std::string& n) { if (f.known(n)) fail("the name '" + n + "' is used twice", line); };
  while (std::getline(in, raw)) {
    ++line;
    auto hash = raw.find('#');
    if (hash != std::string::npos) raw = raw.substr(0, hash);
    std::istringstream ss(raw);
    Words t;
    for (std::string w; ss >> w;) t.push_back(w);
    if (t.empty()) continue;
    const std::string& k = t[0];
    bool setup = k == "film" || k == "ground" || k == "sky" || k == "sun" || k == "keep" || k == "smooth" || k == "fog" || k == "tile" ||
                 k == "box" || k == "ball" || k == "cyl" || k == "group" || k == "pivot";
    if (setup && cur) fail("'" + k + "' must come before the first shot", line);
    if (k == "film") {
      f.w = (int)number(t, 1, line); f.h = (int)number(t, 2, line); f.fps = (int)number(t, 3, line); only(t, 4, line);
      if (f.w < 16 || f.h < 16 || f.fps < 1) fail("film needs: width height fps", line);
    } else if (k == "ground") { f.ground = number(t, 1, line); only(t, 2, line);
    } else if (k == "sky") { f.sky = number(t, 1, line); only(t, 2, line);
    } else if (k == "fog") { f.fog = number(t, 1, line); only(t, 2, line); if (f.fog < 0) fail("fog can't be below zero", line);
    } else if (k == "tile") { f.tile = number(t, 1, line); only(t, 2, line); if (f.tile <= 0) fail("tile must be above zero", line);
    } else if (k == "keep") { f.keep = true; only(t, 1, line);
    } else if (k == "smooth") { f.smooth = std::clamp((int)number(t, 1, line), 1, 4); only(t, 2, line);
    } else if (k == "sun") {   // sun <direction in degrees> <height in degrees>
      double az = number(t, 1, line) * PI / 180, el = number(t, 2, line) * PI / 180; only(t, 3, line);
      f.sun = unit({std::sin(az) * std::cos(el), std::sin(el), std::cos(az) * std::cos(el)});
    } else if (k == "box" || k == "ball" || k == "cyl") {
      Thing th; th.name = word(t, 1, line); fresh(th.name);
      th.kind = k == "box" ? BOX : k == "ball" ? BALL : CYL;
      th.rest.pos = point(t, 2, line);
      size_t i = 5;
      if (th.kind == BOX) { th.size = point(t, i, line); i += 3; }
      else if (th.kind == BALL) th.size.x = number(t, i++, line);
      else { th.size.x = number(t, i, line); th.size.y = number(t, i + 1, line); i += 2; }
      if (th.size.x <= 0 || th.size.y <= 0 || th.size.z <= 0) fail("sizes must be above zero", line);
      if (t.size() > i) th.gray = number(t, i++, line);
      if (th.kind == BOX && t.size() > i) th.rest.turn = number(t, i++, line);
      only(t, i, line);
      f.things.push_back(th);
    } else if (k == "group") {   // group <name> x y z <part> <part> ...
      Group g; g.name = word(t, 1, line); fresh(g.name); g.rest.pos = point(t, 2, line);
      if (t.size() < 6) fail("group needs: name x y z part part ...", line);
      for (size_t i = 5; i < t.size(); ++i) {
        bool found = false;
        for (auto& th : f.things) if (th.name == t[i]) {
          if (th.group >= 0) fail("'" + t[i] + "' is already in a group", line);
          th.group = (int)f.groups.size(); found = true;
        }
        if (!found) fail("group: no object called '" + t[i] + "' above this line", line);
      }
      f.groups.push_back(g);
    } else if (k == "pivot" || (!cur && (k == "turn" || k == "pitch" || k == "roll"))) {  // resting pose
      const std::string& n = word(t, 1, line);
      if (!f.known(n)) fail(k + ": no object called '" + n + "' above this line", line);
      Pose* p = nullptr; V3* pv = nullptr;
      for (auto& th : f.things) if (th.name == n) p = &th.rest, pv = &th.pivot;
      for (auto& g : f.groups) if (g.name == n) p = &g.rest, pv = &g.pivot;
      if (k == "pivot") { *pv = point(t, 2, line); only(t, 5, line); }
      else { (k == "turn" ? p->turn : k == "pitch" ? p->pitch : p->roll) = number(t, 2, line); only(t, 3, line); }
    } else if (k == "shot") {  // shot <name> <seconds>
      Shot s; s.name = word(t, 1, line); s.seconds = number(t, 2, line); s.line = line; only(t, 3, line);
      if (s.seconds <= 0) fail("a shot must be longer than zero seconds", line);
      for (auto& o : f.shots) if (o.name == s.name) fail("two shots are called '" + s.name + "'", line);
      s.lens.v = {{35, 0, 0}};
      f.shots.push_back(s);
      cur = &f.shots.back();
    } else {
      if (!cur) fail("don't know '" + k + "', or it must come after a shot line", line);
      auto named = [&](std::map<std::string, Track>& m, int n) {
        const std::string& o = word(t, 1, line);
        if (!f.known(o)) fail(k + ": no object called '" + o + "'", line);
        if (m.count(o)) fail(k + ": '" + o + "' already has a " + k + " in this shot. Put all points on one line", line);
        m[o] = track(t, 2, n, line);
      };
      auto isName = [&](size_t i) { return i < t.size() && f.known(t[i]); };
      if (k == "lens") cur->lens = track(t, 1, 1, line);
      else if (k == "cam") cur->cam = track(t, 1, 3, line);
      else if (k == "look") {          // look x y z ...   or   look <object> [dx dy dz ...]
        if (isName(1)) { cur->lookAt = t[1]; if (t.size() > 2) cur->look = track(t, 2, 3, line); else { cur->look = Track(); cur->look.v = {{0, 0, 0}}; } }
        else cur->look = track(t, 1, 3, line);
      } else if (k == "follow") {      // follow <object> dx dy dz ...
        if (!isName(1)) fail("follow: no object called '" + word(t, 1, line) + "'", line);
        cur->follow = t[1]; cur->cam = track(t, 2, 3, line);
      } else if (k == "orbit") cur->orbit = true, cur->angle = track(t, 1, 1, line);
      else if (k == "radius") cur->radius = track(t, 1, 1, line);
      else if (k == "height") cur->height = track(t, 1, 1, line);
      else if (k == "ease") { cur->ease = word(t, 1, line); checkEase(cur->ease, line); only(t, 2, line); }
      else if (k == "move") named(cur->moves, 3);
      else if (k == "turn") named(cur->turns, 1);
      else if (k == "pitch") named(cur->pitches, 1);
      else if (k == "roll") named(cur->rolls, 1);
      else fail("unknown word '" + k + "'", line);
    }
  }
  if (f.shots.empty()) fail("No shots in " + path);

  std::map<std::string, Pose> now;
  for (auto& t : f.things) now[t.name] = t.rest;
  for (auto& g : f.groups) now[g.name] = g.rest;
  const std::map<std::string, Pose> rest = now;
  double time = 0; int frame = 0;
  for (auto& s : f.shots) {
    if (!s.look.set()) fail("shot '" + s.name + "' needs a look line", s.line);
    if (s.orbit && s.cam.set()) fail("shot '" + s.name + "' has orbit and cam or follow. Use only one", s.line);
    if (!s.orbit && !s.cam.set()) fail("shot '" + s.name + "' needs a cam, follow or orbit line", s.line);
    if (s.orbit && (!s.radius.set() || !s.height.set())) fail("orbit shot '" + s.name + "' needs radius and height lines", s.line);
    s.startTime = time; s.firstFrame = frame;
    s.frames = std::max(1, (int)std::lround(s.seconds * f.fps));  // cuts always land on whole frames
    time += s.frames / (double)f.fps; frame += s.frames;
    for (Track* r : {&s.lens, &s.cam, &s.look, &s.angle, &s.radius, &s.height}) setTimes(*r, s.seconds);
    for (auto* m : {&s.moves, &s.turns, &s.pitches, &s.rolls}) for (auto& e : *m) setTimes(e.second, s.seconds);
    for (auto& p : s.lens.v) if (p.x <= 0) fail("lens must be above zero", s.lens.line);
    s.begin = f.keep ? now : rest;
    if (f.keep) for (auto& p : now) p.second = poseAt(s, p.first, s.seconds);
  }
  f.totalFrames = frame;
  return f;
}

// rotation and shift that place a point measured from the position point: world = rot * p + shift
static void place(const Pose& p, V3 pivot, M3& rot, V3& shift) {
  M3 y = rotY(p.turn);
  rot = y * (rotX(p.pitch) * rotZ(p.roll));
  shift = p.pos + y * pivot - rot * pivot;
}

struct Disc { double u, v, r2; };   // an object's shadow, seen along the sun
struct View {
  V3 eye, fwd, right, up; double tanHalf; std::vector<Solid> solids; const Shot* shot;
  V3 sunU, sunV; std::vector<Disc> discs;
};

static View viewAt(const Film& f, int frame) {
  const Shot* s = &f.shots.back();
  for (auto& sh : f.shots) if (frame < sh.firstFrame + sh.frames) { s = &sh; break; }
  double raw = s->frames > 1 ? (frame - s->firstFrame) / double(s->frames - 1) : 0;
  double sec = std::clamp(raw, 0.0, 1.0) * s->seconds;
  auto at = [&](const Track& r) { return r.at(sec, s->ease); };
  View v; v.shot = s;

  std::vector<M3> gr(f.groups.size()); std::vector<V3> gs(f.groups.size());
  for (size_t i = 0; i < f.groups.size(); ++i) place(poseAt(*s, f.groups[i].name, sec), f.groups[i].pivot, gr[i], gs[i]);
  std::map<std::string, V3> where;   // position point of every object, for look and follow
  for (size_t i = 0; i < f.groups.size(); ++i) where[f.groups[i].name] = gs[i];
  for (auto& th : f.things) {
    Solid o; o.kind = th.kind; o.gray = th.gray; o.thing = &th;
    V3 shift; place(poseAt(*s, th.name, sec), th.pivot, o.rot, shift);
    o.center = shift + o.rot * V3{0, th.kind == BALL ? 0 : th.size.y / 2, 0};
    if (th.group >= 0) {
      V3 origin = f.groups[th.group].rest.pos;
      o.center = gr[th.group] * (o.center - origin) + gs[th.group];
      shift = gr[th.group] * (shift - origin) + gs[th.group];
      o.rot = gr[th.group] * o.rot;
    }
    where[th.name] = shift;
    o.half = th.size * 0.5; o.radius = th.size.x;
    o.bound = th.kind == BOX ? len(o.half) : th.kind == BALL ? o.radius : std::hypot(o.radius, o.half.y);
    v.solids.push_back(o);
  }

  V3 target = at(s->look);
  if (!s->lookAt.empty()) target = target + where[s->lookAt];
  if (s->orbit) {
    double a = at(s->angle).x * PI / 180, r = at(s->radius).x;
    v.eye = {target.x + std::sin(a) * r, at(s->height).x, target.z + std::cos(a) * r};
  } else {
    v.eye = at(s->cam);
    if (!s->follow.empty()) v.eye = v.eye + where[s->follow];
  }
  v.fwd = unit(target - v.eye);
  V3 side = cross(v.fwd, {0, 1, 0});
  if (len(side) < 1e-6) side = cross(v.fwd, {0, 0, v.fwd.y > 0 ? 1.0 : -1.0});  // straight down or up: -z is the top of the picture
  v.right = unit(side);
  v.up = cross(v.right, v.fwd);
  v.tanHalf = 12.0 / at(s->lens).x;  // 24 mm tall sensor
  v.sunU = unit(cross(f.sun, std::fabs(f.sun.y) < 0.9 ? V3{0, 1, 0} : V3{1, 0, 0}));
  v.sunV = cross(f.sun, v.sunU);
  for (auto& o : v.solids) v.discs.push_back({dot(o.center, v.sunU), dot(o.center, v.sunV), o.bound * o.bound * 1.000001 + 1e-9});
  return v;
}

// Ray hits: distance and normal. Returns false on miss.
static bool hitSolid(const Solid& s, V3 o, V3 d, double& dist, V3& n) {
  V3 oc = o - s.center;
  double b = dot(oc, d), cc = dot(oc, oc), R = s.bound;
  if (cc - b * b > R * R || (b > 0 && cc > R * R)) return false;   // misses the sphere around the object
  if (s.kind == BALL) {
    double q = -b - std::sqrt(std::max(0.0, b * b - cc + R * R));
    if (q < 1e-4) return false;
    dist = q; n = unit(oc + d * q); return true;
  }
  V3 lo = back(s.rot, oc), ld = back(s.rot, d), ln{0, 0, 0};       // into the object's own space
  if (s.kind == BOX) {
    double tmin = -1e30, tmax = 1e30; int axis = 0; double sign = 1;
    double oa[3] = {lo.x, lo.y, lo.z}, da[3] = {ld.x, ld.y, ld.z}, ha[3] = {s.half.x, s.half.y, s.half.z};
    for (int i = 0; i < 3; ++i) {
      if (std::fabs(da[i]) < 1e-12) { if (std::fabs(oa[i]) > ha[i]) return false; continue; }
      double t1 = (-ha[i] - oa[i]) / da[i], t2 = (ha[i] - oa[i]) / da[i];
      double s1 = -1;
      if (t1 > t2) std::swap(t1, t2), s1 = 1;
      if (t1 > tmin) tmin = t1, axis = i, sign = s1;
      tmax = std::min(tmax, t2);
      if (tmin > tmax) return false;
    }
    if (tmin < 1e-4) return false;
    dist = tmin;
    (axis == 0 ? ln.x : axis == 1 ? ln.y : ln.z) = sign;
  } else {  // cylinder along its own y axis
    double r = s.radius, h = s.half.y, best = 1e30;
    double A = ld.x * ld.x + ld.z * ld.z, B = lo.x * ld.x + lo.z * ld.z, C = lo.x * lo.x + lo.z * lo.z - r * r;
    if (A > 1e-14) {
      double disc = B * B - A * C;
      if (disc < 0) return false;
      double q = (-B - std::sqrt(disc)) / A;
      if (q > 1e-4 && std::fabs(lo.y + ld.y * q) <= h) best = q, ln = {(lo.x + ld.x * q) / r, 0, (lo.z + ld.z * q) / r};
    } else if (C > 0) return false;
    if (std::fabs(ld.y) > 1e-14) {
      double side = ld.y > 0 ? -1 : 1, q = (side * h - lo.y) / ld.y, x = lo.x + ld.x * q, z = lo.z + ld.z * q;
      if (q > 1e-4 && q < best && x * x + z * z <= r * r) best = q, ln = {0, side, 0};
    }
    if (best > 1e29) return false;
    dist = best;
  }
  n = s.rot * ln;
  return true;
}

static double distanceTo(const Solid& s, V3 p) {  // from a point to the surface, negative = inside
  V3 q = back(s.rot, p - s.center);
  if (s.kind == BALL) return len(q) - s.radius;
  V3 d = s.kind == BOX ? V3{std::fabs(q.x) - s.half.x, std::fabs(q.y) - s.half.y, std::fabs(q.z) - s.half.z}
                       : V3{std::hypot(q.x, q.z) - s.radius, std::fabs(q.y) - s.half.y, -1e30};
  V3 o{std::max(d.x, 0.0), std::max(d.y, 0.0), std::max(d.z, 0.0)};
  return len(o) + std::min(std::max(d.x, std::max(d.y, d.z)), 0.0);
}

typedef std::vector<const Solid*> Row;
// The objects one row of the picture can see. It keeps big films fast.
static void rowSees(const Film& f, const View& v, double sy, Row& row) {
  V3 n = unit(cross(v.right, v.fwd + v.up * ((1 - sy / f.h * 2) * v.tanHalf)));
  row.clear();
  for (auto& s : v.solids) {
    V3 c = s.center - v.eye;
    if (std::fabs(dot(c, n)) <= s.bound * 1.000001 + 1e-9 && dot(c, v.fwd) > -s.bound - 1e-9) row.push_back(&s);
  }
}
static bool firstHit(const Row& row, V3 o, V3 d, double& dist, V3& n, double& gray, bool& isGround) {
  dist = 1e30; isGround = false; bool any = false;
  if (d.y < -1e-9) { double t = -o.y / d.y; if (t > 1e-4) { dist = t; n = {0, 1, 0}; isGround = true; any = true; } }
  for (const Solid* s : row) {
    double t; V3 nn;
    if (hitSolid(*s, o, d, t, nn) && t < dist) { dist = t; n = nn; gray = s->gray; isGround = false; any = true; }
  }
  return any;
}
static bool inShadow(const View& v, V3 o, V3 d) {
  double t; V3 n;
  double u = dot(o, v.sunU), w = dot(o, v.sunV);
  for (size_t i = 0; i < v.discs.size(); ++i) {
    const Disc& c = v.discs[i];
    double a = c.u - u, b = c.v - w;
    if (a * a + b * b <= c.r2 && hitSolid(v.solids[i], o, d, t, n)) return true;
  }
  return false;
}

static unsigned char toByte(double c) { c = std::pow(std::clamp(c, 0.0, 1.0), 1 / 2.2); return (unsigned char)std::lround(c * 255); }

static double shade(const Film& f, const View& v, const Row& row, double sx, double sy) {
  double aspect = f.w / double(f.h);
  double px = (sx / f.w * 2 - 1) * v.tanHalf * aspect, py = (1 - sy / f.h * 2) * v.tanHalf;
  V3 d = unit(v.fwd + v.right * px + v.up * py);
  double dist, gray = 0; V3 n; bool ground;
  if (!firstHit(row, v.eye, d, dist, n, gray, ground)) return mix(f.sky, f.sky * 0.7, std::max(0.0, d.y));  // plain sky, a little darker up high
  V3 p = v.eye + d * dist;
  if (ground) {  // checker floor, 1 m unless the film says otherwise, so every camera move reads clearly
    bool odd = ((int)std::floor(p.x / f.tile) + (int)std::floor(p.z / f.tile)) & 1;
    gray = f.ground + (odd ? 0.05 : -0.05);
  }
  double sunLight = std::max(0.0, dot(n, f.sun));
  if (sunLight > 0 && inShadow(v, p + n * 1e-3, f.sun)) sunLight = 0;
  double c = gray * (0.32 + 0.68 * sunLight);
  return mix(c, f.sky, 1 - std::exp(-dist * f.fog));
}

static void renderFrame(const Film& f, int frame, std::vector<unsigned char>& rgb) {
  View v = viewAt(f, frame);
  rgb.assign((size_t)f.w * f.h * 3, 0);
  int k = f.smooth;
  auto rows = [&](int y0, int y1) {
    std::vector<Row> see(k);
    for (int y = y0; y < y1; ++y) {
      for (int j = 0; j < k; ++j) rowSees(f, v, y + (j + 0.5) / k, see[j]);
      for (int x = 0; x < f.w; ++x) {
        double c = 0;
        for (int j = 0; j < k; ++j) for (int i = 0; i < k; ++i) c += shade(f, v, see[j], x + (i + 0.5) / k, y + (j + 0.5) / k);
        unsigned char b = toByte(c / (k * k));
        size_t i = ((size_t)y * f.w + x) * 3;
        rgb[i] = rgb[i + 1] = rgb[i + 2] = b;
      }
    }
  };
  unsigned n = std::max(1u, std::thread::hardware_concurrency());
  std::vector<std::thread> pool;
  for (unsigned i = 0; i < n; ++i) pool.emplace_back(rows, (int)(f.h * i / n), (int)(f.h * (i + 1) / n));
  for (auto& t : pool) t.join();
}

// Prints the closest the camera gets to any object in each shot. Returns the number of problem shots.
static int check(const Film& f, double limit) {
  int bad = 0;
  std::printf("%-14s %9s %7s  %s\n", "shot", "closest m", "frame", "object");
  for (auto& s : f.shots) {
    double best = 1e30; int at = 0; std::string who = "-";
    for (int i = s.firstFrame; i < s.firstFrame + s.frames; ++i) {
      View v = viewAt(f, i);
      if (v.eye.y < best) best = v.eye.y, at = i, who = "the floor";
      for (auto& o : v.solids) { double d = distanceTo(o, v.eye); if (d < best) best = d, at = i, who = o.thing->name; }
    }
    const char* note = best < 0 ? "  <- CAMERA INSIDE" : best < limit ? "  <- TOO CLOSE" : "";
    if (*note) ++bad;
    std::printf("%-14s %9.3f %7d  %s%s\n", s.name.c_str(), best, at, who.c_str(), note);
  }
  std::printf(bad ? "check: %d shot(s) to fix\n" : "check: ok\n", bad);
  return bad;
}

int main(int argc, char** argv) {
  if (argc < 2) {
    std::fprintf(stderr, "Usage: motionguide film.shots [--plan | --check [meters] | --frame N out.ppm]\n");
    return 1;
  }
  Film f = load(argv[1]);
  std::string mode = argc > 2 ? argv[2] : "";
  if (mode == "--plan") {
    std::printf("%-14s %8s %8s %7s %7s\n", "shot", "start", "end", "frames", "middle");
    for (auto& s : f.shots)
      std::printf("%-14s %8.3f %8.3f %7d %7.3f\n", s.name.c_str(), s.startTime, s.startTime + s.frames / (double)f.fps,
                  s.frames, s.startTime + s.frames / (2.0 * f.fps));
    std::printf("total: %.3f s, %d frames at %d fps, %dx%d\n", f.totalFrames / (double)f.fps, f.totalFrames, f.fps, f.w, f.h);
    return 0;
  }
  if (mode == "--check") return check(f, argc > 3 ? std::atof(argv[3]) : 0.0) ? 2 : 0;
  std::vector<unsigned char> rgb;
  if (mode == "--frame") {
    if (argc < 5) fail("Usage: motionguide film.shots --frame N out.ppm");
    renderFrame(f, std::clamp(std::atoi(argv[3]), 0, f.totalFrames - 1), rgb);
    FILE* out = std::fopen(argv[4], "wb");
    if (!out) fail("Can't write " + std::string(argv[4]));
    std::fprintf(out, "P6\n%d %d\n255\n", f.w, f.h);
    std::fwrite(rgb.data(), 1, rgb.size(), out);
    std::fclose(out);
    return 0;
  }
  if (!mode.empty()) fail("Unknown option " + mode);
#ifdef _WIN32
  _setmode(_fileno(stdout), _O_BINARY);
#endif
  for (int i = 0; i < f.totalFrames; ++i) {
    renderFrame(f, i, rgb);
    std::fwrite(rgb.data(), 1, rgb.size(), stdout);
    if (i % f.fps == 0) std::fprintf(stderr, "\rframe %d / %d", i, f.totalFrames);
  }
  std::fprintf(stderr, "\rdone: %d frames            \n", f.totalFrames);
  return 0;
}
