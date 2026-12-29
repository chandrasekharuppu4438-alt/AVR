import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Sun, Sunset, CloudSun } from 'lucide-react';
import { Plot, PlotStatus } from '../../types/aja';
import {
  createAsphaltTexture,
  createContactShadowTexture,
  createPlotLabelTexture,
  createTravertineTexture,
  createTurfTexture,
} from './textures';

type CameraPreset = 'aerial' | 'clubhouse' | 'corner' | 'top';
type LightingMood = 'golden' | 'dusk' | 'day';

interface Masterplan3DProps {
  plots: Plot[];
  selectedPlotId: string | null;
  onSelectPlot: (plot: Plot) => void;
  ventureName: string;
  heightClass?: string;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  aerial: { label: 'Aerial', pos: [26, 21, 30], target: [0, 0.5, 0] },
  clubhouse: { label: 'Clubhouse', pos: [11, 7.5, 16], target: [0, 1.4, -1] },
  corner: { label: 'Corner View', pos: [-26, 15, 22], target: [0, 0.6, 0] },
  top: { label: 'Top Plan', pos: [0.01, 40, 10], target: [0, 0, 0] },
};

const STATUS_COLORS: Record<PlotStatus, { hex: number; emissive: number }> = {
  AVAILABLE: { hex: 0x1e7e5a, emissive: 0x0b3a28 },
  RESERVED: { hex: 0xc9902a, emissive: 0x4b3208 },
  SOLD: { hex: 0x8f3434, emissive: 0x381111 },
  BLOCKED: { hex: 0x48505b, emissive: 0x161a1f },
};

const MOOD_SETTINGS: Record<
  LightingMood,
  {
    bg: number;
    fogDensity: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    exposure: number;
  }
> = {
  golden: {
    bg: 0x141820,
    fogDensity: 0.0085,
    sunColor: 0xffd296,
    sunIntensity: 2.35,
    sunPos: [24, 20, 16],
    hemiSky: 0x8ab4df,
    hemiGround: 0x262119,
    hemiIntensity: 0.78,
    exposure: 1.08,
  },
  dusk: {
    bg: 0x0c1018,
    fogDensity: 0.011,
    sunColor: 0x99b8ec,
    sunIntensity: 1.35,
    sunPos: [-22, 16, 18],
    hemiSky: 0x5c7aa8,
    hemiGround: 0x16181e,
    hemiIntensity: 0.62,
    exposure: 0.96,
  },
  day: {
    bg: 0x1e252f,
    fogDensity: 0.0068,
    sunColor: 0xfff3dc,
    sunIntensity: 2.55,
    sunPos: [18, 30, 14],
    hemiSky: 0xbcd4ec,
    hemiGround: 0x353b32,
    hemiIntensity: 0.95,
    exposure: 1.12,
  },
};

function computePlotPosition(row: number, col: number): [number, number] {
  // Split into North (rows 0-2) and South (rows 3-5) flanking the central 60-ft avenue & clubhouse plaza
  const colSpacing = 4.65;
  const xOffset = col < 3 ? -3.4 : 3.4;
  const x = (col - 2.5) * colSpacing + xOffset;

  const rowSpacing = 4.1;
  const zOffset = row < 3 ? -3.6 : 3.6;
  const z = (row - 2.5) * rowSpacing + zOffset;
  return [x, z];
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function Masterplan3D({
  plots,
  selectedPlotId,
  onSelectPlot,
  ventureName,
  heightClass = 'h-[580px] md:h-[640px]',
}: Masterplan3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<CameraPreset>('aerial');
  const [mood, setMood] = useState<LightingMood>('golden');
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredInfo, setHoveredInfo] = useState<Plot | null>(null);
  const [webglError, setWebglError] = useState(false);

  const plotsRef = useRef(plots);
  const selectedIdRef = useRef(selectedPlotId);
  const onSelectPlotRef = useRef(onSelectPlot);

  plotsRef.current = plots;
  selectedIdRef.current = selectedPlotId;
  onSelectPlotRef.current = onSelectPlot;

  const sceneApiRef = useRef<{
    setCameraPreset: (p: CameraPreset) => void;
    setLightingMood: (m: LightingMood) => void;
    syncPlots: (nextPlots: Plot[], nextSelectedId: string | null) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const isSoftwareGl = detectSoftwareGl();
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = MOOD_SETTINGS.golden.exposure;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(MOOD_SETTINGS.golden.bg);
      const fog = new THREE.FogExp2(MOOD_SETTINGS.golden.bg, MOOD_SETTINGS.golden.fogDensity);
      scene.fog = fog;

      // Mandatory studio reflections via RoomEnvironment
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      roomEnv.dispose();
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        38,
        (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
        0.5,
        240
      );
      camera.position.set(...CAMERA_PRESETS.aerial.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI / 2.12;
      controls.minPolarAngle = 0.2;
      controls.minDistance = 12;
      controls.maxDistance = 68;
      controls.target.set(...CAMERA_PRESETS.aerial.target);
      controls.update();

      // Balanced 3-point lighting rig
      const hemiLight = new THREE.HemisphereLight(
        MOOD_SETTINGS.golden.hemiSky,
        MOOD_SETTINGS.golden.hemiGround,
        MOOD_SETTINGS.golden.hemiIntensity
      );
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(
        MOOD_SETTINGS.golden.sunColor,
        MOOD_SETTINGS.golden.sunIntensity
      );
      sunLight.position.set(...MOOD_SETTINGS.golden.sunPos);
      sunLight.castShadow = !isSoftwareGl;
      sunLight.shadow.mapSize.set(2048, 2048);
      const d = 28;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 80;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.025;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x88a8d8, 0.55);
      rimLight.position.set(-22, 12, -20);
      scene.add(rimLight);

      // Disposable registry
      const disposables: { dispose: () => void }[] = [];
      const track = <T extends { dispose: () => void }>(item: T): T => {
        disposables.push(item);
        return item;
      };

      const asphaltH = track(createAsphaltTexture(maxAniso, false));
      const asphaltV = track(createAsphaltTexture(maxAniso, true));
      const turfTex = track(createTurfTexture(maxAniso));
      const travertineTex = track(createTravertineTexture(maxAniso));
      const contactShadowTex = track(createContactShadowTexture());

      // Shared PBR materials
      const goldBrassMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0xc9a45c,
          metalness: 0.92,
          roughness: 0.2,
          anisotropy: isSoftwareGl ? 0 : 0.7,
          clearcoat: 0.4,
        })
      );
      const darkBronzeMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x1d2026,
          metalness: 0.65,
          roughness: 0.35,
        })
      );
      const travertineMat = track(
        new THREE.MeshStandardMaterial({
          map: travertineTex,
          color: 0xdbd4c6,
          roughness: 0.78,
          metalness: 0.05,
        })
      );
      const glassMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0x9ec4e6,
          roughness: 0.08,
          metalness: 0.05,
          transmission: isSoftwareGl ? 0 : 0.78,
          transparent: true,
          opacity: isSoftwareGl ? 0.42 : 1,
          ior: 1.5,
          thickness: 0.5,
          clearcoat: 1.0,
        })
      );

      // 1. Extended natural ground plane (no void edges)
      const horizonGeo = track(new THREE.PlaneGeometry(240, 240));
      const horizonMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x12161c,
          roughness: 0.95,
          metalness: 0.02,
        })
      );
      const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
      horizonMesh.rotation.x = -Math.PI / 2;
      horizonMesh.position.y = -0.18;
      horizonMesh.receiveShadow = true;
      scene.add(horizonMesh);

      // 2. Main estate turf plinth
      const estateW = 40;
      const estateD = 36;
      const estateGeo = track(new THREE.BoxGeometry(estateW, 0.22, estateD));
      const estateMat = track(
        new THREE.MeshStandardMaterial({
          map: turfTex,
          roughness: 0.92,
          metalness: 0.02,
        })
      );
      const estateBase = new THREE.Mesh(estateGeo, estateMat);
      estateBase.position.y = -0.09;
      estateBase.receiveShadow = true;
      scene.add(estateBase);

      // Estate perimeter architectural boundary wall + brass coping
      const kerbMat = track(
        new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.72, metalness: 0.1 })
      );
      const addPerimeterWall = (w: number, d: number, x: number, z: number) => {
        const g = track(new THREE.BoxGeometry(w, 0.45, d));
        const m = new THREE.Mesh(g, kerbMat);
        m.position.set(x, 0.225, z);
        m.castShadow = true;
        m.receiveShadow = true;
        scene.add(m);
      };
      addPerimeterWall(estateW, 0.35, 0, -estateD / 2 + 0.18);
      addPerimeterWall(estateW, 0.35, 0, estateD / 2 - 0.18);
      addPerimeterWall(0.35, estateD, -estateW / 2 + 0.18, 0);
      addPerimeterWall(0.35, estateD, estateW / 2 - 0.18, 0);

      // 3. Central 60-ft avenue spine (Horizontal & Vertical)
      asphaltH.repeat.set(5, 1);
      const hRoadGeo = track(new THREE.BoxGeometry(estateW - 0.8, 0.05, 5.2));
      const hRoadMat = track(
        new THREE.MeshStandardMaterial({ map: asphaltH, roughness: 0.86, metalness: 0.04 })
      );
      const hRoad = new THREE.Mesh(hRoadGeo, hRoadMat);
      hRoad.position.set(0, 0.025, 0);
      hRoad.receiveShadow = true;
      scene.add(hRoad);

      asphaltV.repeat.set(1, 4.5);
      const vRoadGeo = track(new THREE.BoxGeometry(5.0, 0.052, estateD - 0.8));
      const vRoadMat = track(
        new THREE.MeshStandardMaterial({ map: asphaltV, roughness: 0.86, metalness: 0.04 })
      );
      const vRoad = new THREE.Mesh(vRoadGeo, vRoadMat);
      vRoad.position.set(0, 0.026, 0);
      vRoad.receiveShadow = true;
      scene.add(vRoad);

      // 4. Composite Central Clubhouse & Reflection Pavilion (9 distinct parts)
      const clubhouse = new THREE.Group();
      clubhouse.position.set(0, 0.05, 0);

      const shadowGeo = track(new THREE.PlaneGeometry(8.8, 8.8));
      const shadowMat = track(
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.5 })
      );
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.015;
      clubhouse.add(shadowPlane);

      const plazaRingGeo = track(new THREE.CylinderGeometry(3.8, 4.0, 0.14, 32));
      const plazaRing = new THREE.Mesh(plazaRingGeo, travertineMat);
      plazaRing.position.y = 0.07;
      plazaRing.receiveShadow = true;
      clubhouse.add(plazaRing);

      const poolGeo = track(new THREE.CylinderGeometry(3.1, 3.1, 0.16, 32));
      const poolMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0x1e4d5f,
          roughness: 0.06,
          metalness: 0.22,
          clearcoat: 1.0,
        })
      );
      const poolMesh = new THREE.Mesh(poolGeo, poolMat);
      poolMesh.position.y = 0.08;
      clubhouse.add(poolMesh);

      const corePlinthGeo = track(new THREE.BoxGeometry(3.1, 0.3, 3.1));
      const corePlinth = new THREE.Mesh(corePlinthGeo, travertineMat);
      corePlinth.position.y = 0.28;
      corePlinth.castShadow = true;
      corePlinth.receiveShadow = true;
      clubhouse.add(corePlinth);

      // Glass atrium volume
      const atriumGeo = track(new THREE.BoxGeometry(2.3, 1.55, 2.3));
      const atrium = new THREE.Mesh(atriumGeo, glassMat);
      atrium.position.y = 1.2;
      clubhouse.add(atrium);

      // Corner structural brass colonnade columns
      const colGeo = track(new THREE.CylinderGeometry(0.09, 0.11, 1.65, 12));
      [
        [-1.32, -1.32],
        [1.32, -1.32],
        [-1.32, 1.32],
        [1.32, 1.32],
      ].forEach(([cx, cz]) => {
        const colMesh = new THREE.Mesh(colGeo, goldBrassMat);
        colMesh.position.set(cx, 1.25, cz);
        colMesh.castShadow = true;
        clubhouse.add(colMesh);
      });

      // Cantilevered dark bronze architectural roof slab
      const roofGeo = track(new THREE.BoxGeometry(3.8, 0.22, 3.8));
      const roof = new THREE.Mesh(roofGeo, darkBronzeMat);
      roof.position.y = 2.18;
      roof.castShadow = true;
      roof.receiveShadow = true;
      clubhouse.add(roof);

      // Upper champagne brass crown trim
      const crownGeo = track(new THREE.BoxGeometry(4.0, 0.06, 4.0));
      const crown = new THREE.Mesh(crownGeo, goldBrassMat);
      crown.position.y = 2.32;
      clubhouse.add(crown);

      // Skylight lantern
      const lanternGeo = track(new THREE.BoxGeometry(1.4, 0.35, 1.4));
      const lantern = new THREE.Mesh(lanternGeo, glassMat);
      lantern.position.y = 2.52;
      clubhouse.add(lantern);

      // Accent spire finial
      const finialGeo = track(new THREE.OctahedronGeometry(0.24, 0));
      const finial = new THREE.Mesh(finialGeo, goldBrassMat);
      finial.position.y = 3.05;
      finial.rotation.y = Math.PI / 4;
      clubhouse.add(finial);

      scene.add(clubhouse);

      // 5. Grand Entry Archway Pavilion at South Gate (composite 7-part group)
      const gateGroup = new THREE.Group();
      gateGroup.position.set(0, 0.04, estateD / 2 - 0.6);

      const pylonGeo = track(new THREE.BoxGeometry(0.95, 2.7, 1.2));
      const leftPylon = new THREE.Mesh(pylonGeo, travertineMat);
      leftPylon.position.set(-3.1, 1.35, 0);
      leftPylon.castShadow = true;
      gateGroup.add(leftPylon);

      const rightPylon = new THREE.Mesh(pylonGeo, travertineMat);
      rightPylon.position.set(3.1, 1.35, 0);
      rightPylon.castShadow = true;
      gateGroup.add(rightPylon);

      const beamGeo = track(new THREE.BoxGeometry(8.2, 0.45, 1.45));
      const beam = new THREE.Mesh(beamGeo, darkBronzeMat);
      beam.position.set(0, 2.8, 0);
      beam.castShadow = true;
      gateGroup.add(beam);

      const beamTrimGeo = track(new THREE.BoxGeometry(8.4, 0.08, 1.52));
      const beamTrim = new THREE.Mesh(beamTrimGeo, goldBrassMat);
      beamTrim.position.set(0, 3.05, 0);
      gateGroup.add(beamTrim);

      const plaqueGeo = track(new THREE.BoxGeometry(3.2, 0.24, 0.08));
      const plaque = new THREE.Mesh(plaqueGeo, goldBrassMat);
      plaque.position.set(0, 2.8, 0.74);
      gateGroup.add(plaque);

      scene.add(gateGroup);

      // 6. InstancedMesh Avenue Trees (trunks + sculptural canopies)
      const treeCoords: [number, number][] = [];
      for (let i = -16; i <= 16; i += 4) {
        if (Math.abs(i) < 5) continue;
        treeCoords.push([i, -3.15], [i, 3.15]);
      }
      for (let z = -15; z <= 15; z += 5) {
        if (Math.abs(z) < 5) continue;
        treeCoords.push([-18.4, z], [18.4, z]);
      }
      // Corner garden clusters
      treeCoords.push([-18.2, -16.2], [18.2, -16.2], [-18.2, 16.2], [18.2, 16.2]);

      const trunkGeo = track(new THREE.CylinderGeometry(0.11, 0.16, 1.0, 7));
      const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.94 }));
      const canopyGeo = track(new THREE.DodecahedronGeometry(0.68, 1));
      const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x2f5a3e, roughness: 0.88 }));

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
      trunks.castShadow = !isSoftwareGl;
      canopies.castShadow = !isSoftwareGl;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      treeCoords.forEach(([tx, tz], i) => {
        const s = 0.86 + ((i * 37) % 100) / 300;
        dummy.position.set(tx, 0.5 * s, tz);
        dummy.scale.set(s, s, s);
        dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx, 1.38 * s, tz);
        dummy.scale.set(s * 1.06, s * 1.18, s * 1.06);
        dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);

        tint.setHSL(0.36 + ((i * 13) % 10) * 0.005, 0.3, 0.24 + ((i * 7) % 10) * 0.01);
        canopies.setColorAt(i, tint);
      });
      trunks.computeBoundingSphere();
      canopies.computeBoundingSphere();
      scene.add(trunks, canopies);

      // 7. InstancedMesh Brass Avenue Streetlights
      const lampCoords: [number, number][] = [];
      for (let x = -14; x <= 14; x += 7) {
        if (Math.abs(x) < 4) continue;
        lampCoords.push([x, -2.62], [x, 2.62]);
      }
      const postGeo = track(new THREE.CylinderGeometry(0.035, 0.05, 1.15, 8));
      const bulbGeo = track(new THREE.BoxGeometry(0.14, 0.14, 0.14));
      const bulbMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffe4ad,
          emissive: 0xc9a45c,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        })
      );
      const posts = new THREE.InstancedMesh(postGeo, darkBronzeMat, lampCoords.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
      lampCoords.forEach(([lx, lz], i) => {
        dummy.position.set(lx, 0.58, lz);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        posts.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lx, 1.2, lz);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);
      });
      posts.computeBoundingSphere();
      bulbs.computeBoundingSphere();
      scene.add(posts, bulbs);

      // 8. Interactive 3D Estate Plots (beveled ExtrudeGeometry + crisp CanvasTexture labels)
      interface PlotVisual {
        group: THREE.Group;
        slab: THREE.Mesh;
        slabMat: THREE.MeshStandardMaterial;
        trim: THREE.LineSegments;
        trimMat: THREE.LineBasicMaterial;
        labelMat: THREE.MeshBasicMaterial;
        targetY: number;
        currentY: number;
      }

      const plotVisuals = new Map<string, PlotVisual>();
      const pickables: THREE.Mesh[] = [];
      const plotW = 3.85;
      const plotD = 3.35;

      const shape = new THREE.Shape();
      const hw = plotW / 2;
      const hd = plotD / 2;
      const rad = 0.12;
      shape.moveTo(-hw + rad, -hd);
      shape.lineTo(hw - rad, -hd);
      shape.quadraticCurveTo(hw, -hd, hw, -hd + rad);
      shape.lineTo(hw, hd - rad);
      shape.quadraticCurveTo(hw, hd, hw - rad, hd);
      shape.lineTo(-hw + rad, hd);
      shape.quadraticCurveTo(-hw, hd, -hw, hd - rad);
      shape.lineTo(-hw, -hd + rad);
      shape.quadraticCurveTo(-hw, -hd, -hw + rad, -hd);

      const extrudeGeo = track(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.06,
          bevelSegments: 2,
        })
      );
      extrudeGeo.rotateX(Math.PI / 2);

      const edgesGeo = track(new THREE.EdgesGeometry(extrudeGeo));
      const labelPlaneGeo = track(new THREE.PlaneGeometry(2.55, 1.6));

      const buildOrSyncPlots = (nextPlots: Plot[], nextSelectedId: string | null) => {
        // Clear old plots if venture switched
        if (plotVisuals.size > 0 && !plotVisuals.has(nextPlots[0]?.id ?? '')) {
          plotVisuals.forEach((pv) => {
            scene.remove(pv.group);
            pv.slabMat.dispose();
            pv.trimMat.dispose();
            pv.labelMat.map?.dispose();
            pv.labelMat.dispose();
          });
          plotVisuals.clear();
          pickables.length = 0;
        }

        nextPlots.forEach((plot) => {
          const isSelected = plot.id === nextSelectedId;
          const colors = STATUS_COLORS[plot.status];
          let pv = plotVisuals.get(plot.id);

          if (!pv) {
            const [px, pz] = computePlotPosition(plot.row, plot.col);
            const group = new THREE.Group();
            group.position.set(px, 0.36, pz);

            const slabMat = new THREE.MeshStandardMaterial({
              color: colors.hex,
              emissive: colors.emissive,
              emissiveIntensity: 0.25,
              roughness: plot.isCorner ? 0.32 : 0.48,
              metalness: plot.isCorner ? 0.25 : 0.1,
            });
            const slab = new THREE.Mesh(extrudeGeo, slabMat);
            slab.castShadow = !isSoftwareGl;
            slab.receiveShadow = true;
            slab.userData = { plotId: plot.id };
            slab.layers.set(1);
            camera.layers.enable(1);
            group.add(slab);
            pickables.push(slab);

            const trimMat = new THREE.LineBasicMaterial({
              color: plot.isCorner ? 0xc9a45c : 0x202730,
              transparent: true,
              opacity: plot.isCorner ? 0.85 : 0.45,
            });
            const trim = new THREE.LineSegments(edgesGeo, trimMat);
            trim.position.y = 0.005;
            group.add(trim);

            const labelTex = createPlotLabelTexture(plot.plotNumber, plot.areaSqYd, maxAniso);
            const labelMat = new THREE.MeshBasicMaterial({
              map: labelTex,
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -1,
            });
            const labelMesh = new THREE.Mesh(labelPlaneGeo, labelMat);
            labelMesh.rotation.x = -Math.PI / 2;
            labelMesh.position.y = 0.06;
            group.add(labelMesh);

            scene.add(group);
            pv = {
              group,
              slab,
              slabMat,
              trim,
              trimMat,
              labelMat,
              targetY: 0.36,
              currentY: 0.36,
            };
            plotVisuals.set(plot.id, pv);
          } else {
            pv.slabMat.color.setHex(colors.hex);
            pv.slabMat.emissive.setHex(colors.emissive);
          }

          pv.targetY = isSelected ? 0.72 : 0.36;
          pv.slabMat.emissiveIntensity = isSelected ? 0.78 : 0.25;
          pv.trimMat.color.setHex(isSelected ? 0xf2d183 : plot.isCorner ? 0xc9a45c : 0x202730);
          pv.trimMat.opacity = isSelected ? 1 : plot.isCorner ? 0.85 : 0.45;
        });
      };

      buildOrSyncPlots(plotsRef.current, selectedIdRef.current);

      // Smooth transition state
      let camGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
      let hoveredPlotId: string | null = null;
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;

          let animating = false;

          if (camGoal) {
            const k = isSoftwareGl ? 12 : 5.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoal.pos.x, k, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoal.pos.y, k, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoal.pos.z, k, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoal.target.x, k, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoal.target.y, k, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoal.target.z, k, dt);

            if (
              camera.position.distanceTo(camGoal.pos) < 0.08 &&
              controls.target.distanceTo(camGoal.target) < 0.08
            ) {
              camera.position.copy(camGoal.pos);
              controls.target.copy(camGoal.target);
              camGoal = null;
            } else {
              animating = true;
            }
          }

          plotVisuals.forEach((pv, id) => {
            const hoverBoost = id === hoveredPlotId && id !== selectedIdRef.current ? 0.22 : 0;
            const goalY = pv.targetY + hoverBoost;
            if (Math.abs(pv.currentY - goalY) > 0.004) {
              pv.currentY = THREE.MathUtils.damp(pv.currentY, goalY, isSoftwareGl ? 14 : 9, dt);
              pv.group.position.y = pv.currentY;
              animating = true;
            }
          });

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty || animating) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      controls.addEventListener('start', () => {
        camGoal = null;
      });
      controls.addEventListener('change', requestRender);

      // Raycasting with throttling
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointer = new THREE.Vector2();
      let lastMove = 0;

      const updatePointer = (ev: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerMove = (ev: PointerEvent) => {
        const now = performance.now();
        if (now - lastMove < 40) return;
        lastMove = now;
        updatePointer(ev);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickables, false);
        const hitId = hits.length > 0 ? (hits[0].object.userData.plotId as string) : null;
        if (hitId !== hoveredPlotId) {
          hoveredPlotId = hitId;
          renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
          const matched = hitId ? plotsRef.current.find((p) => p.id === hitId) ?? null : null;
          setHoveredInfo(matched);
          requestRender();
        }
      };

      let downX = 0;
      let downY = 0;
      const onPointerDown = (ev: PointerEvent) => {
        downX = ev.clientX;
        downY = ev.clientY;
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
        updatePointer(ev);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickables, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.plotId as string;
          const found = plotsRef.current.find((p) => p.id === hitId);
          if (found) {
            onSelectPlotRef.current(found);
          }
        }
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError(true);
      };
      const onContextRestored = () => {
        setWebglError(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const onResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 600;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      window.addEventListener('resize', onResize);

      // Expose imperative API for React UI buttons
      sceneApiRef.current = {
        setCameraPreset: (p: CameraPreset) => {
          const cfg = CAMERA_PRESETS[p];
          camGoal = {
            pos: new THREE.Vector3(...cfg.pos),
            target: new THREE.Vector3(...cfg.target),
          };
          requestRender();
        },
        setLightingMood: (m: LightingMood) => {
          const s = MOOD_SETTINGS[m];
          scene.background = new THREE.Color(s.bg);
          fog.color.setHex(s.bg);
          fog.density = s.fogDensity;
          sunLight.color.setHex(s.sunColor);
          sunLight.intensity = s.sunIntensity;
          sunLight.position.set(...s.sunPos);
          hemiLight.color.setHex(s.hemiSky);
          hemiLight.groundColor.setHex(s.hemiGround);
          hemiLight.intensity = s.hemiIntensity;
          renderer.toneMappingExposure = s.exposure;
          requestRender();
        },
        syncPlots: (nextPlots: Plot[], nextSelectedId: string | null) => {
          buildOrSyncPlots(nextPlots, nextSelectedId);
          requestRender();
        },
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        plotVisuals.forEach((pv) => {
          pv.slabMat.dispose();
          pv.trimMat.dispose();
          pv.labelMat.map?.dispose();
          pv.labelMat.dispose();
        });
        disposables.forEach((item) => item.dispose());
        envTex.dispose();
        renderer.dispose();
        sceneApiRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncPlots(plots, selectedPlotId);
  }, [plots, selectedPlotId]);

  const handlePreset = (p: CameraPreset) => {
    setPreset(p);
    sceneApiRef.current?.setCameraPreset(p);
  };

  const handleMood = (m: LightingMood) => {
    setMood(m);
    sceneApiRef.current?.setLightingMood(m);
  };

  const counts = {
    available: plots.filter((p) => p.status === 'AVAILABLE').length,
    reserved: plots.filter((p) => p.status === 'RESERVED').length,
    sold: plots.filter((p) => p.status === 'SOLD').length,
    blocked: plots.filter((p) => p.status === 'BLOCKED').length,
  };

  return (
    <div className={`relative w-full overflow-hidden rounded-lg border border-white/10 bg-[#11151B] ${heightClass}`}>
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F1318] p-8 text-center">
          <p className="font-display text-2xl text-[#F4F1EA]">Interactive 3D Layout Unavailable</p>
          <p className="mt-2 max-w-md text-sm text-[#A9A69E]">
            WebGL rendering is unavailable in this browser context. You can still browse and book all plots from the inventory grid below.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Scene Title & Legend (solid rgba surface, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-3">
        <div className="rounded-md border border-white/10 bg-[#0B0E12]/90 px-4 py-2.5">
          <p className="font-display text-lg leading-tight text-[#F4F1EA]">{ventureName}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A9A69E] tabular-nums">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-xs bg-[#1E7E5A]" />
              Available {counts.available}
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-xs bg-[#C9902A]" />
              Reserved {counts.reserved}
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-xs bg-[#8F3434]" />
              Sold {counts.sold}
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-xs bg-[#48505B]" />
              Blocked {counts.blocked}
            </span>
          </div>
        </div>

        {hoveredInfo && (
          <div className="rounded-md border border-[#C9A45C]/40 bg-[#0B0E12]/92 px-3.5 py-2 text-right">
            <p className="font-mono text-xs font-medium text-[#C9A45C]">
              Plot {hoveredInfo.plotNumber} · {hoveredInfo.status}
            </p>
            <p className="mt-0.5 text-xs text-[#F4F1EA] tabular-nums">
              {hoveredInfo.areaSqYd} sq yd · {hoveredInfo.facing}
            </p>
          </div>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 flex w-full max-w-[min(860px,94%)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-md border border-b-0 border-white/12 bg-[#0B0E12]/92 px-3 py-1 text-xs font-medium text-[#A9A69E] transition-colors hover:text-[#F4F1EA] whitespace-nowrap shrink-0"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-lg border border-white/12 bg-[#0B0E12]/94 px-4 py-2.5 shadow-2xl">
            <div className="flex items-center gap-1">
              {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePreset(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preset === key
                      ? 'bg-[#C9A45C] text-[#090B0E]'
                      : 'text-[#A9A69E] hover:bg-white/5 hover:text-[#F4F1EA]'
                  }`}
                >
                  {CAMERA_PRESETS[key].label}
                </button>
              ))}
            </div>

            <span className="hidden h-5 w-px bg-white/12 sm:inline-block" aria-hidden="true" />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleMood('golden')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mood === 'golden'
                    ? 'bg-white/12 text-[#F4F1EA]'
                    : 'text-[#A9A69E] hover:bg-white/5 hover:text-[#F4F1EA]'
                }`}
              >
                <Sunset className="h-3.5 w-3.5" />
                Golden
              </button>
              <button
                type="button"
                onClick={() => handleMood('day')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mood === 'day'
                    ? 'bg-white/12 text-[#F4F1EA]'
                    : 'text-[#A9A69E] hover:bg-white/5 hover:text-[#F4F1EA]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Day
              </button>
              <button
                type="button"
                onClick={() => handleMood('dusk')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mood === 'dusk'
                    ? 'bg-white/12 text-[#F4F1EA]'
                    : 'text-[#A9A69E] hover:bg-white/5 hover:text-[#F4F1EA]'
                }`}
              >
                <CloudSun className="h-3.5 w-3.5" />
                Dusk
              </button>
            </div>

            <span className="hidden h-5 w-px bg-white/12 sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handlePreset('aerial')}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#A9A69E] transition-colors hover:bg-white/5 hover:text-[#F4F1EA] whitespace-nowrap shrink-0"
              title="Reset camera angle"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset View
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
