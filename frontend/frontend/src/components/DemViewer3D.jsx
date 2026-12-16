import { useEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls as ThreeOrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

function OrbitControls({ enableDamping = true }) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => {
    const c = new ThreeOrbitControls(camera, gl.domElement);
    c.enableDamping = enableDamping;
    return c;
  }, [camera, gl.domElement, enableDamping]);

  useEffect(() => () => controls.dispose(), [controls]);
  useFrame(() => controls.update());
  return null;
}

// simple terrain-like colour ramp (low -> high)
const STOPS = [[0.0, [0.17, 0.35, 0.65]], [0.25, [0.2, 0.6, 0.35]], [0.55, [0.85, 0.8, 0.5]], [0.8, [0.55, 0.4, 0.3]], [1.0, [1, 1, 1]]];
function ramp(t) {
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1], [t1, c1] = STOPS[i];
      const k = (t - t0) / (t1 - t0);
      return c0.map((v, j) => v + (c1[j] - v) * k);
    }
  }
  return STOPS[STOPS.length - 1][1];
}

function Terrain({ heights, exaggeration }) {
  const geometry = useMemo(() => {
    try {
      console.log("Terrain: Creating geometry with heights:", heights);
      
      const n = heights.size;
      if (!n || n < 2) throw new Error(`Invalid terrain size: ${n}`);
      
      const expectedCount = n * n;
      const dataLength = Array.isArray(heights.data) ? heights.data.length : (heights.data?.length || 0);
      
      console.log(`Terrain: n=${n}, expectedCount=${expectedCount}, dataLength=${dataLength}`);
      
      if (dataLength !== expectedCount) {
        throw new Error(`Height data length ${dataLength} doesn't match expected size ${expectedCount} (${n}×${n})`);
      }
      
      const g = new THREE.PlaneGeometry(2, 2, n - 1, n - 1);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      
      console.log(`Terrain: PlaneGeometry created with ${pos.count} vertices`);
      
      let validCount = 0, invalidCount = 0;
      for (let i = 0; i < pos.count; i++) {
        const rawH = heights.data[i];
        const h = parseFloat(rawH);
        if (!isFinite(h)) {
          invalidCount++;
          console.warn(`Invalid height at ${i}: ${rawH}`);
          pos.setY(i, 0);
        } else {
          validCount++;
          pos.setY(i, h * exaggeration);
        }
        const c = ramp(h + 0.5);
        colors.set(c, i * 3);
      }
      
      console.log(`Terrain: Set ${validCount} valid heights, ${invalidCount} invalid`);
      
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      g.computeVertexNormals();
      console.log("Terrain: Geometry created successfully");
      return g;
    } catch (e) {
      console.error("Terrain: Failed to create geometry:", e);
      throw e;
    }
  }, [heights, exaggeration]);

  if (!geometry) {
    console.warn("Terrain: No geometry, rendering red mesh");
    return <mesh><meshStandardMaterial color="red" /></mesh>;
  }

  return (
    <mesh geometry={geometry} name="terrain">
      <meshStandardMaterial vertexColors flatShading={false} roughness={0.9} />
    </mesh>
  );
}

export default function DemViewer3D({ heights }) {
  const [exag, setExag] = useState(0.6);
  const [renderError, setRenderError] = useState(null);
  
  console.log("DemViewer3D: Mounted with heights:", heights);
  
  if (!heights || !heights.data || !heights.size) {
    console.warn("DemViewer3D: Invalid heights object");
    return (
      <div className="viewer" style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1a1a", color: "#aaa" }}>
        <p>⚠ Invalid or missing height data</p>
      </div>
    );
  }
  
  if (renderError) {
    console.error("DemViewer3D: Showing error state:", renderError);
    return (
      <div className="viewer" style={{ display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
        <p>⚠ 3D render error</p>
        <small style={{ color: "#888", marginTop: "10px", textAlign: "center", maxWidth: "400px" }}>{renderError}</small>
      </div>
    );
  }
  
  const handleCanvasError = (error) => {
    console.error("DemViewer3D: Canvas error caught:", error);
    setRenderError(error?.message || String(error));
  };
  
  try {
    return (
      <div>
        <label className="chk">
          Vertical exaggeration
          <input type="range" min="0.1" max="2" step="0.05" value={exag} onChange={(e) => setExag(+e.target.value)} /> {exag.toFixed(2)}×
        </label>
        <div className="viewer" style={{ width: "100%", height: "70vh", position: "relative" }}>
          <Canvas 
            camera={{ position: [1.6, 1.4, 1.6], fov: 45 }}
            onError={handleCanvasError}
            gl={{ antialias: true, alpha: false, clearColor: 0x05070b }}
            style={{ width: "100%", height: "100%", display: "block" }}
            onCreated={() => console.log("DemViewer3D: Canvas created")}
          >
            <ambientLight intensity={0.5} />
            <directionalLight position={[3, 4, 2]} intensity={1.4} />
            <Terrain heights={heights} exaggeration={exag} />
            <OrbitControls enableDamping />
          </Canvas>
        </div>
      </div>
    );
  } catch (e) {
    console.error("DemViewer3D: Render error:", e);
    setRenderError(e.message);
    return <div className="error">{e.message}</div>;
  }
}
