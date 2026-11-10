import { ORANGE } from "@/lib/orange/config";

/** The animated hillside: one still plate with its looping video laid exactly over it. */
export function Scene() {
  return (
    <div className="scene" aria-hidden>
      <div className="scene-box">
        <img className="scene-plate" src={ORANGE.scene.plate} alt="" fetchPriority="high" />
        <video
          className="scene-video"
          src={ORANGE.scene.video}
          poster={ORANGE.scene.plate}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
      </div>
      <div className="scene-veil" />
    </div>
  );
}
