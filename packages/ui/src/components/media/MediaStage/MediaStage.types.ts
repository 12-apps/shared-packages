export type { StageFailReason, StageFit, StageProvider, StageShape } from './MediaStage.base';
import type { MediaStageBaseProps, StageEmbedBaseProps, StageImageBaseProps, StageVideoBaseProps } from './MediaStage.base';

/** The web stage: a `<div>`. */
export type MediaStageProps = MediaStageBaseProps;
/** The web still: an `<img>`. */
export type StageImageProps = StageImageBaseProps;
/** The web video: a `<video>`. */
export type StageVideoProps = StageVideoBaseProps;
/** The web embed: the provider's `<iframe>`. */
export type StageEmbedProps = StageEmbedBaseProps;
