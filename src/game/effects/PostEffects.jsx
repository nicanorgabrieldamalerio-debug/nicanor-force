import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

// The final look: contact shadows, glow around bright spots, film-like colour, darker corners.
// Low quality skips all of this.
export default function PostEffects({ ambientOcclusion }) {
  return (
    <EffectComposer multisampling={4}>
      {ambientOcclusion && <N8AO aoRadius={1.1} distanceFalloff={0.7} intensity={2.6} quality="performance" halfRes />}
      <Bloom intensity={0.55} luminanceThreshold={1.05} luminanceSmoothing={0.25} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={-0.07} />
      <BrightnessContrast brightness={0.012} contrast={0.09} />
      <Vignette offset={0.28} darkness={0.55} />
    </EffectComposer>
  );
}
