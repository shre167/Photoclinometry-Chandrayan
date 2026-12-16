import { useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";

function Moon() {
  const meshRef = useRef();

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.rotation.z = 0.3;
    }
  }, []);

  // Create moon texture with craters
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    // Moon surface
    const gradient = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    gradient.addColorStop(0, "#e8e8e8");
    gradient.addColorStop(0.7, "#d0d0d0");
    gradient.addColorStop(1, "#808080");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);

    // Add craters
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    for (let i = 0; i < 50; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = Math.random() * 15 + 5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    if (meshRef.current) {
      meshRef.current.material.map = texture;
      meshRef.current.material.needsUpdate = true;
    }
  }, []);

  return (
    <mesh ref={meshRef} scale={1.2}>
      <sphereGeometry args={[1, 64, 64]} />
      <meshPhongMaterial color="#ffffff" shininess={5} />
    </mesh>
  );
}

export default function MoonHeader() {
  return (
    <div style={{ width: 60, height: 60, position: "relative" }}>
      <Canvas
        camera={{ position: [0, 0, 2.5], fov: 50 }}
        gl={{ antialias: true, alpha: true, clearColor: 0x000000 }}
        style={{ width: "100%", height: "100%" }}
      >
        <ambientLight intensity={0.6} />
        <pointLight position={[2, 2, 2]} intensity={0.8} />
        <Moon />
      </Canvas>
    </div>
  );
}
