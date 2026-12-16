import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import "../styles/moon-phases.css";

export default function MoonPhases3D() {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const moonGroupRef = useRef(null);
  const [currentPhase, setCurrentPhase] = useState(0);

  useEffect(() => {
    // Setup scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d1a);
    sceneRef.current = scene;

    // Setup camera
    const camera = new THREE.PerspectiveCamera(
      75,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.z = 2.5;
    cameraRef.current = camera;

    // Setup renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Create moon group (for rotation)
    const moonGroup = new THREE.Group();
    scene.add(moonGroup);
    moonGroupRef.current = moonGroup;

    // Moon geometry with high detail
    const moonGeometry = new THREE.SphereGeometry(1, 128, 128);

    // Create moon texture programmatically (gray lunar surface)
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");

    // Base lunar gray
    ctx.fillStyle = "#8b8680";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Add crater variations using noise
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Generate Perlin-like noise for craters
    for (let i = 0; i < data.length; i += 4) {
      const noise = Math.random() * 40;
      const variation = Math.sin(i / 1000) * 20;
      const baseColor = 100 + noise + variation;
      data[i] = baseColor;
      data[i + 1] = baseColor - 5;
      data[i + 2] = baseColor - 10;
      data[i + 3] = 255;
    }

    // Add crater-like features
    const numCraters = 300;
    for (let i = 0; i < numCraters; i++) {
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      const radius = Math.random() * 50 + 5;
      const depth = Math.random() * 100;

      ctx.fillStyle = `rgba(50, 50, 50, ${Math.random() * 0.3})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Crater rim highlight
      ctx.strokeStyle = `rgba(150, 150, 150, ${Math.random() * 0.2})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.putImageData(imageData, 0, 0);
    const moonTexture = new THREE.CanvasTexture(canvas);
    moonTexture.anisotropy = renderer.capabilities.maxAnisotropy;

    // Moon material
    const moonMaterial = new THREE.MeshPhongMaterial({
      map: moonTexture,
      shininess: 5,
      emissive: 0x1a1a1a,
    });

    const moon = new THREE.Mesh(moonGeometry, moonMaterial);
    moon.castShadow = true;
    moon.receiveShadow = true;
    moonGroup.add(moon);

    // Create phase shadow (black sphere to show phases)
    const phaseShadowGeometry = new THREE.SphereGeometry(1.01, 128, 128);
    const phaseShadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      emissive: 0x000000,
    });
    const phaseShadow = new THREE.Mesh(phaseShadowGeometry, phaseShadowMaterial);
    phaseShadow.position.z = 0.01;
    moonGroup.add(phaseShadow);

    // Lighting - sun light
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
    sunLight.position.set(5, 3, 5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    scene.add(sunLight);

    // Ambient light for visibility
    const ambientLight = new THREE.AmbientLight(0x444466, 0.4);
    scene.add(ambientLight);

    // Add stars in background
    const starsGeometry = new THREE.BufferGeometry();
    const starCount = 1000;
    const starPositions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 100;
      starPositions[i + 1] = (Math.random() - 0.5) * 100;
      starPositions[i + 2] = (Math.random() - 0.5) * 100;
    }

    starsGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starsMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.1,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starsGeometry, starsMaterial);
    scene.add(stars);

    // Animation loop
    let animationId;
    const animate = () => {
      animationId = requestAnimationFrame(animate);

      // Rotate moon slowly
      moonGroup.rotation.y += 0.0003;

      // Update phase shadow position based on currentPhase (0 to 1 for full cycle)
      const phaseOffset = Math.sin(currentPhase * Math.PI * 2) * 2;
      phaseShadow.position.x = phaseOffset;

      renderer.render(scene, camera);
    };
    animate();

    // Handle resize
    const handleResize = () => {
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationId);
      if (containerRef.current && renderer.domElement.parentNode === containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
      moonGeometry.dispose();
      moonMaterial.dispose();
      phaseShadowGeometry.dispose();
      phaseShadowMaterial.dispose();
      starsGeometry.dispose();
      starsMaterial.dispose();
      renderer.dispose();
    };
  }, []);

  // Update phase based on slider
  const handlePhaseChange = (e) => {
    setCurrentPhase(parseFloat(e.target.value));
  };

  const phaseNames = [
    "New Moon",
    "Waxing Crescent",
    "First Quarter",
    "Waxing Gibbous",
    "Full Moon",
    "Waning Gibbous",
    "Last Quarter",
    "Waning Crescent",
  ];

  const getPhaseIndex = Math.floor((currentPhase % 1) * phaseNames.length);

  return (
    <div className="moon-phases-container">
      <div className="moon-canvas" ref={containerRef}></div>

      <div className="moon-controls">
        <div className="phase-info">
          <h3>{phaseNames[getPhaseIndex]}</h3>
          <p>{(currentPhase % 1 * 100).toFixed(0)}% illuminated</p>
        </div>

        <div className="phase-slider-container">
          <label>Moon Phase Cycle</label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.001"
            value={currentPhase}
            onChange={handlePhaseChange}
            className="phase-slider"
          />
        </div>

        <div className="phase-indicators">
          {phaseNames.map((name, idx) => (
            <div
              key={idx}
              className={`phase-dot ${
                idx === getPhaseIndex ? "active" : ""
              }`}
              onClick={() => setCurrentPhase(idx / phaseNames.length)}
              title={name}
            ></div>
          ))}
        </div>
      </div>
    </div>
  );
}
