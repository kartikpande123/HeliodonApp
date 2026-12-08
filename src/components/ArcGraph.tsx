import { Camera } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";

export type SunResult = {
  place: string;
  lat: string;
  lon: string;
  tz: string;
  altitude: string;
  zenith: string;
  azimuth: string;
  arcAngle: string;
  carriageAngle: string;
  sunrise: string;
  sunset: string;
  isAboveHorizon: boolean;
  utcISO: string;
};

// NEW: optional onRendered callback, fired once the scene has drawn the update
type Props = { result: SunResult | null; onRendered?: () => void };

// ─── Layout knobs ────────────────────────────────────────────────────────────
const CARD_PADDING = 16;
const BOX_GAP = 3;

// NEW: if the WebView never reports back, stop showing the loader after this
const RENDER_TIMEOUT_MS = 20000;

const THREE_VERSION = "0.160.0";

const HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin:0; padding:0; width:100%; height:100%; background:#0f172a; overflow:hidden; }
  #mount { position:absolute; inset:0; }
  canvas { display:block; touch-action:none; }
  #overlay {
    position:absolute; top:10px; left:10px; padding:10px 12px;
    background:rgba(15,23,42,0.85); border:1px solid #475569; border-radius:8px;
    color:#f8fafc; font-family:'Courier New', monospace; font-size:12px; line-height:1.5;
    pointer-events:none; backdrop-filter:blur(4px);
  }
  #overlay .sub { color:#94a3b8; font-size:10px; }
  #overlay .gap { margin-top:8px; }
</style>
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm/"
} }
</script>
</head>
<body>
<div id="mount"></div>
<div id="overlay">
  <div><span id="arcV" style="color:#7dd3fc;font-weight:bold">0.00°</span> Arc Angle</div>
  <div class="sub">arc rotation motor</div>
  <div class="gap"><span id="carV" style="color:#fcd34d;font-weight:bold">0.00°</span> Carriage Angle</div>
  <div class="sub">carriage motor</div>
</div>

<script type="module">
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const clamp01 = (v) => Math.max(0, Math.min(1, v));
function getSunLook(altDeg) {
  const dayColor = new THREE.Color(0xfbbf24);
  const lowColor = new THREE.Color(0xff5a1f);
  const darkColor = new THREE.Color(0x4a1d0a);
  let color;
  if (altDeg > 0) color = lowColor.clone().lerp(dayColor, clamp01(altDeg / 20));
  else color = darkColor.clone().lerp(lowColor, clamp01((altDeg + 6) / 6));
  const brightness = Math.max(0.08, Math.min(1, (altDeg + 6) / 26));
  return { color, brightness };
}

const el = document.getElementById("mount");
const W = () => el.clientWidth, H = () => el.clientHeight;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(W(), H());
renderer.setPixelRatio(window.devicePixelRatio);
// Shadows disabled globally
renderer.shadowMap.enabled = false; 
el.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);
scene.fog = new THREE.FogExp2(0x0f172a, 0.04);

const camera = new THREE.PerspectiveCamera(45, W() / H(), 0.1, 200);
const CAM_POS = new THREE.Vector3(7.5, 5.5, 9.5);
const CAM_TARGET = new THREE.Vector3(0, 1.4, 0);
camera.position.copy(CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.copy(CAM_TARGET);
controls.minDistance = 3;
controls.maxDistance = 25;
controls.maxPolarAngle = Math.PI * 0.495;

// ── Lights ──
scene.add(new THREE.AmbientLight(0x4466aa, 1.1));
const key = new THREE.DirectionalLight(0xaaccff, 1.2);
key.position.set(5, 8, 5);
// Light shadows disabled
key.castShadow = false; 
scene.add(key);

// ── Ground ──
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(8, 64),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95, metalness: 0.05 })
);
ground.rotation.x = -Math.PI / 2;
// Ground shadow receiver disabled
ground.receiveShadow = false; 
scene.add(ground);

const grid = new THREE.GridHelper(16, 32, 0x334155, 0x1e293b);
grid.position.y = 0.005;
scene.add(grid);

// ── Apartment ──
const apt = new THREE.Group();
apt.scale.set(0.45, 0.45, 0.45);
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
const body = box(2.0, 3.0, 2.0, bodyMat);
body.position.y = 1.5; 
// Individual castShadow removed
apt.add(body);

const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
const stairExit = box(0.8, 0.6, 0.8, roofMat);
stairExit.position.set(-0.4, 3.3, -0.4); apt.add(stairExit);
const hvac = box(0.6, 0.4, 1.0, roofMat);
hvac.position.set(0.5, 3.2, 0.4); apt.add(hvac);

const parapetMat = new THREE.MeshStandardMaterial({ color: 0x64748b });
[[2.1,0.15,0.1,0,3.05,1.0],[2.1,0.15,0.1,0,3.05,-1.0],[0.1,0.15,2.1,-1.0,3.05,0],[0.1,0.15,2.1,1.0,3.05,0]]
  .forEach(([w,h,d,x,y,z]) => { const p = box(w,h,d,parapetMat); p.position.set(x,y,z); apt.add(p); });

const winMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 });

const door = box(0.5, 0.8, 0.05, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.3 }));
door.position.set(0, 0.4, 1.01); apt.add(door);
const awning = box(0.8, 0.05, 0.4, new THREE.MeshStandardMaterial({ color: 0x3b82f6 }));
awning.position.set(0, 0.9, 1.15); apt.add(awning);

[-0.6, 0.6].forEach((x) => [1.3, 2.1].forEach((y) => {
  const w = box(0.3, 0.3, 0.05, winMat); w.position.set(x, y, 1.01); apt.add(w);
}));

const stairMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 });
const spine = box(0.2, 3.0, 0.2, stairMat);
spine.position.set(0.6, 1.5, -1.1); apt.add(spine);
[0.5, 1.5, 2.5].forEach((y) => {
  const l = box(0.8, 0.05, 0.4, stairMat);
  l.position.set(0.2, y, -1.1); apt.add(l);
});
[1.3, 2.1].forEach((y) => {
  const w = box(0.3, 0.3, 0.05, winMat); w.position.set(-0.6, y, -1.01); apt.add(w);
});

const balconyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0 });
[0.8, 1.8, 2.8].forEach((y) => {
  const f = box(0.4, 0.1, 1.2, balconyMat);
  f.position.set(-1.2, y, 0); apt.add(f);
  const r = box(0.05, 0.3, 1.2, stairMat);
  r.position.set(-1.4, y + 0.15, 0); apt.add(r);
  const w = box(0.05, 0.5, 0.8, winMat);
  w.position.set(-1.01, y + 0.25, 0); apt.add(w);
});

const billboard = box(0.05, 1.8, 1.6, new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.9 }));
billboard.position.set(1.01, 1.8, 0); apt.add(billboard);
[0.6, -0.6].forEach((z) => {
  const w = box(0.05, 0.3, 0.3, winMat); w.position.set(1.01, 2.7, z); apt.add(w);
});
scene.add(apt);

// ── Compass labels ──
const makeLabel = (text, x, z, color = "#94a3b8") => {
  const canvas = document.createElement("canvas");
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color; ctx.font = "bold 38px monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 32, 32);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true })
  );
  sprite.position.set(x, 0.25, z);
  sprite.scale.set(0.8, 0.8, 1);
  scene.add(sprite);
};
makeLabel("N", 0, -4.5); makeLabel("S", 0, 4.5);
makeLabel("E", 4.5, 0);  makeLabel("W", -4.5, 0);

// ── Dynamic part: arc + carriage + sun light + ray (rebuilt on each result) ──
const ARC_R = 3.5;
let dyn = null;

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}

// NEW: seq identifies which update this is, so React can match the reply
function build(arcAngle, carriageAngle, sunAltitude, seq) {
  if (dyn) { scene.remove(dyn); disposeGroup(dyn); }
  dyn = new THREE.Group();

  document.getElementById("arcV").textContent = arcAngle.toFixed(2) + "°";
  document.getElementById("carV").textContent = carriageAngle.toFixed(2) + "°";

  const arcGroup = new THREE.Group();
  const arcCurve = new THREE.Curve();
  arcCurve.getPoint = (t) => {
    const a = t * Math.PI;
    return new THREE.Vector3(Math.cos(a) * ARC_R, Math.sin(a) * ARC_R, 0);
  };
  const arcTube = new THREE.Mesh(
    new THREE.TubeGeometry(arcCurve, 96, 0.05, 10, false),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 })
  );
  arcGroup.add(arcTube);

  const clampedTheta = Math.max(-90, Math.min(90, arcAngle - 90));
  arcGroup.rotation.x = (clampedTheta * Math.PI) / 180;
  arcGroup.position.y = 0.1;
  dyn.add(arcGroup);

  const { color: sunColor, brightness } = getSunLook(sunAltitude);

  const localAngle = Math.PI - (carriageAngle * Math.PI) / 180;
  const localPos = new THREE.Vector3(Math.cos(localAngle) * ARC_R, Math.sin(localAngle) * ARC_R, 0);
  const carPos = localPos.clone().applyEuler(arcGroup.rotation).add(arcGroup.position);

  const carriage = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 24, 24),
    new THREE.MeshStandardMaterial({
      color: sunColor, emissive: sunColor,
      emissiveIntensity: 0.3 + 1.7 * brightness, metalness: 0.3, roughness: 0.3,
    })
  );
  carriage.position.copy(carPos); 
  dyn.add(carriage);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 20, 20),
    new THREE.MeshBasicMaterial({ color: sunColor, transparent: true, opacity: 0.16 * brightness, depthWrite: false })
  );
  glow.position.copy(carPos);
  dyn.add(glow);

  // PointLight no longer casts shadows
  const sunLight = new THREE.PointLight(sunColor, 5 * brightness, 12, 1.6);
  sunLight.position.copy(carPos);
  sunLight.castShadow = false; 
  dyn.add(sunLight);

  const ray = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([carPos.clone(), new THREE.Vector3(0, 1.0, 0)]),
    new THREE.LineDashedMaterial({
      color: sunColor, dashSize: 0.15, gapSize: 0.1,
      transparent: true, opacity: 0.25 + 0.5 * brightness,
    })
  );
  ray.computeLineDistances();
  dyn.add(ray);

  scene.add(dyn);

  // NEW: wait two frames so the new geometry is really on screen, then tell
  // React Native this update is done (it hides the loader).
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "rendered", seq: seq }));
    }
  }));
}

window.updateScene = (arc, car, alt, seq) => build(arc, car, alt, seq);
window.resetCamera = () => {
  camera.position.copy(CAM_POS);
  controls.target.copy(CAM_TARGET);
  controls.update();
};

const animate = () => {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
};
animate();

window.addEventListener("resize", () => {
  camera.aspect = W() / H();
  camera.updateProjectionMatrix();
  renderer.setSize(W(), H());
});

if (window.__pending) { window.updateScene(...window.__pending); window.__pending = null; }
window.__ready = true;
</script>
</body>
</html>`;

const LEGEND = [
  { color: "#94a3b8", label: "Semicircular arc" },
  { color: "#fbbf24", label: "Carriage / sun" },
  { color: "#e2e8f0", label: "Apartment" },
  { color: "#fbbf24", label: "Sun ray" },
];

const ArcGraph = ({ result, onRendered }: Props) => {
  const webRef = useRef<WebView>(null);
  const [loaded, setLoaded] = useState(false);

  // NEW: true from the moment an update starts until the scene has drawn it
  const [busy, setBusy] = useState(true);
  const seqRef = useRef(0); // id of the latest update sent to the WebView
  const renderedSeqRef = useRef(0); // id of the latest update the WebView confirmed
  const onRenderedRef = useRef(onRendered);
  onRenderedRef.current = onRendered;

  // NEW: if the result goes away, the WebView unmounts, so start from scratch
  useEffect(() => {
    if (!result) {
      setLoaded(false);
      setBusy(true);
    }
  }, [result]);

  useEffect(() => {
    if (!result || !loaded) return;
    const a = parseFloat(result.arcAngle);
    const c = parseFloat(result.carriageAngle);
    const alt = parseFloat(result.altitude);

    const seq = ++seqRef.current;
    setBusy(true);

    webRef.current?.injectJavaScript(
      `(function(){
         if (window.__ready && window.updateScene) { window.updateScene(${a}, ${c}, ${alt}, ${seq}); }
         else { window.__pending = [${a}, ${c}, ${alt}, ${seq}]; }
       })(); true;`,
    );

    // NEW: safety net so the loader can never get stuck forever
    const t = setTimeout(() => {
      if (seqRef.current === seq && renderedSeqRef.current !== seq) {
        renderedSeqRef.current = seq;
        setBusy(false);
        onRenderedRef.current?.();
      }
    }, RENDER_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [result, loaded]);

  // NEW: the WebView tells us when the scene has really drawn an update
  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg?.type === "rendered" && msg.seq === seqRef.current) {
        renderedSeqRef.current = msg.seq;
        setBusy(false);
        onRenderedRef.current?.();
      }
    } catch {}
  };

  const resetCamera = () =>
    webRef.current?.injectJavaScript(
      "window.resetCamera && window.resetCamera(); true;",
    );

  if (!result) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>
          Enter location and time to visualize
        </Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.sceneWrap}>
        <WebView
          ref={webRef}
          originWhitelist={["*"]}
          source={{ html: HTML }}
          style={styles.web}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          nestedScrollEnabled
          androidLayerType="hardware"
          mixedContentMode="always"
          onLoadEnd={() => setLoaded(true)}
          onMessage={onMessage}
        />

        {/* NEW: loader. Solid on first load, translucent on later updates */}
        {busy && (
          <View
            style={[
              styles.loading,
              loaded && styles.loadingUpdate,
            ]}
            pointerEvents="none"
          >
            <ActivityIndicator color="#7dd3fc" />
            <Text style={styles.loadingText}>
              {loaded ? "Updating graphic…" : "Loading 3D scene…"}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.resetBtn}
          onPress={resetCamera}
          activeOpacity={0.85}
        >
          <Camera size={14} color="#fff" />
          <Text style={styles.resetText}>Reset Camera</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.legend}>
        {LEGEND.map(({ color, label }) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  emptyContainer: {
    minHeight: 300,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderStyle: "dashed",
  },
  emptyText: { color: "#94a3b8", fontSize: 14 },
  sceneWrap: {
    height: 440,
    marginHorizontal: -(CARD_PADDING - BOX_GAP),
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#334155",
  },
  web: { flex: 1, backgroundColor: "#0f172a" },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#0f172a",
  },
  // NEW: see-through version used while updating an already visible scene
  loadingUpdate: { backgroundColor: "rgba(15,23,42,0.72)" },
  loadingText: { color: "#cbd5e1", fontSize: 12, fontWeight: "600" },
  resetBtn: {
    position: "absolute",
    bottom: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#2563eb",
  },
  resetText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
    marginTop: 12,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 11, color: "#64748b" },
});

export default ArcGraph;