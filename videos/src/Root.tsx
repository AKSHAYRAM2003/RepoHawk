import type { FC } from "react";
import { Composition } from "remotion";
import { Themed, type Mode } from "./kit";
import { Diagram } from "./Diagram";
import { DiagramCompact } from "./DiagramCompact";
import { Chat } from "./Chat";
import { Scout } from "./Scout";
import { BlindSpots } from "./BlindSpots";
import { AGENTS_FPS, AGENTS_LENGTH, AgentsFilm } from "./AgentsFilm";

const videos: { id: string; scene: FC; seconds: number; width: number; height: number; inApp?: boolean }[] = [
  { id: "diagram", scene: Diagram, seconds: 26, width: 1200, height: 680, inApp: true },
  { id: "diagram-compact", scene: DiagramCompact, seconds: 26, width: 560, height: 520, inApp: true },
  { id: "chat", scene: Chat, seconds: 12, width: 560, height: 520 },
  { id: "scout", scene: Scout, seconds: 13, width: 560, height: 520 },
  { id: "blind-spots", scene: BlindSpots, seconds: 10, width: 560, height: 520 },
];

export const Root = () => (
  <>
    {videos.map(({ id, scene: Scene, seconds, width, height, inApp }) => (
      <Composition
        key={id}
        id={id}
        component={({ theme }: { theme: Mode }) => (
          <Themed mode={theme} inApp={inApp}>
            <Scene />
          </Themed>
        )}
        defaultProps={{ theme: "light" as Mode }}
        durationInFrames={seconds * 30}
        fps={30}
        width={width}
        height={height}
      />
    ))}
    <Composition id="agents-film" component={AgentsFilm} durationInFrames={AGENTS_LENGTH} fps={AGENTS_FPS} width={1920} height={1080} />
  </>
);
