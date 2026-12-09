import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { Sparkles } from '@react-three/drei';
import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export function HeroThreeScene({ className = '' }: { readonly className?: string }) {
  const [isFallback, setIsFallback] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const update = () => setIsFallback(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (isFallback === true) {
    return null;
  }

  return (
    <motion.div
      className={`absolute inset-0 overflow-hidden ${className}`}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.1, ease: 'easeOut' }}
      aria-hidden="true"
    >
      {isFallback === undefined ? null : (
        <Canvas
          camera={{ position: [0, 2.1, 7], fov: 42 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
        >
          <ambientLight intensity={0.28} color="#ffe9e6" />
          <HeroSceneContents />
          <EffectComposer multisampling={0}>
            <Bloom intensity={0.65} luminanceThreshold={0.45} luminanceSmoothing={0.35} mipmapBlur />
          </EffectComposer>
        </Canvas>
      )}
    </motion.div>
  );
}

function HeroSceneContents() {
  const spotlight = useRef<THREE.PointLight>(null);
  const pointer = useThree((state) => state.pointer);

  useFrame(() => {
    if (spotlight.current === null) return;
    spotlight.current.position.x += (pointer.x * 4.5 - spotlight.current.position.x) * 0.06;
    spotlight.current.position.z += (-pointer.y * 2.5 - spotlight.current.position.z) * 0.06;
  });

  return (
    <>
      <pointLight ref={spotlight} position={[1.5, 2.8, 1]} intensity={3.2} distance={8} color="#ff5a52" />
      <pointLight position={[-3, 1.5, 2]} intensity={1.1} distance={7} color="#ffffff" />
      <ShuttlecockModel />
      <Sparkles count={45} scale={[9, 3.8, 5]} size={2.2} speed={0.18} color="#ff6a63" opacity={0.45} />
    </>
  );
}

function ShuttlecockModel() {
  const shuttlecock = useRef<THREE.Group>(null);

  useFrame(({ clock }, delta) => {
    if (shuttlecock.current === null) return;
    shuttlecock.current.rotation.y += delta * 0.42;
    shuttlecock.current.rotation.z = Math.sin(clock.elapsedTime * 0.7) * 0.08;
    shuttlecock.current.position.y = 1.7 + Math.sin(clock.elapsedTime * 1.1) * 0.12;
  });

  return (
    <group ref={shuttlecock} position={[-0.25, 2.15, 0.25]} rotation={[0.2, -0.45, -0.35]} scale={0.82}>
      <mesh position={[0, -0.42, 0]} castShadow>
        <sphereGeometry args={[0.32, 16, 10]} />
        <meshPhysicalMaterial
          color="#d92d2d"
          emissive="#8c1c1c"
          emissiveIntensity={1.2}
          roughness={0.26}
          metalness={0.12}
          clearcoat={0.7}
        />
      </mesh>
      <mesh position={[0, 0.2, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.7, 1.2, 8, 1, true]} />
        <meshPhysicalMaterial
          color="#ffffff"
          emissive="#ffd5d1"
          emissiveIntensity={0.18}
          roughness={0.22}
          metalness={0.04}
          clearcoat={0.35}
          side={THREE.DoubleSide}
          transparent
          opacity={0.94}
        />
      </mesh>
      {[-0.42, -0.21, 0, 0.21, 0.42].map((x) => (
        <mesh key={x} position={[x, 0.2, 0.02]} rotation={[0, 0, x * 0.45]}>
          <boxGeometry args={[0.035, 1.18, 0.025]} />
          <meshPhysicalMaterial color="#ff4a43" emissive="#ff4a43" emissiveIntensity={0.7} roughness={0.3} clearcoat={0.5} />
        </mesh>
      ))}
    </group>
  );
}
