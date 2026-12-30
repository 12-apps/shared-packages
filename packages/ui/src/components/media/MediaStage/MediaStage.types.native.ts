export type { StageFailReason, StageFit, StageProvider, StageShape } from './MediaStage.base';
import type { MediaStageBaseProps, StageEmbedBaseProps, StageImageBaseProps, StageVideoBaseProps } from './MediaStage.base';

/** The native stage: a `View`. */
export type MediaStageProps = MediaStageBaseProps;
/** The native still: an `Image`. */
export type StageImageProps = StageImageBaseProps;
/** The native video: `react-native-webview`'s `WebView`. */
export type StageVideoProps = StageVideoBaseProps;
/** The native embed: `react-native-webview`'s `WebView`. */
export type StageEmbedProps = StageEmbedBaseProps;
