import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import { FPS, TOTAL_FRAME } from "./tema";

export const Root: React.FC = () => (
  <Composition
    id="EfekNusantara"
    component={Video}
    durationInFrames={TOTAL_FRAME}
    fps={FPS}
    width={1920}
    height={1080}
  />
);
