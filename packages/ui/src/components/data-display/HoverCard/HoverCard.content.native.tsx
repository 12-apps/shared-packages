import * as React from 'react';
import { ActivityIndicator, Platform, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { HoverCardBaseProps, HoverCardVariant } from './HoverCard.base';
import { wordsOf } from './HoverCard.look.native';
import { HOVER_CARD } from './HoverCard.metrics';
import { webAria } from '../../../platform/aria';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Avatar } from '../Avatar/Avatar.native';

export interface HoverCardContentProps
  extends Pick<HoverCardBaseProps, 'title' | 'description' | 'avatar' | 'loading' | 'loadingComponent' | 'loadingText'> {
  variant: HoverCardVariant;
  children: React.ReactNode;
  testId: (part: string) => string;
}

/** The web's `h6` and `subtitle1` are both an `<h6>`; its `body2` is a paragraph. */
const HEADING = { role: 'heading', ...webAria({ 'aria-level': 6 }) } as const;

function Loading({ loadingComponent, loadingText }: HoverCardContentProps): React.JSX.Element {
  const theme = useUiTheme();
  const { factor } = theme.density;
  const words = wordsOf(theme, 'body2', 'secondary');
  return (
    <View style={{ minHeight: HOVER_CARD.loadingMinHeight * factor, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      {loadingComponent ? (
        renderTextChildren(loadingComponent, words)
      ) : (
        <View style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing(1) }}>
          <ActivityIndicator
            size={Platform.OS === 'ios' ? 'small' : HOVER_CARD.spinner * factor}
            color={theme.palette.primary.main}
          />
          <Text style={[words, { flexShrink: 1 }]}>{loadingText}</Text>
        </View>
      )}
    </View>
  );
}

/** A string is a source; an element takes the size, under a style of its own. */
function Portrait({ avatar }: { avatar: string | React.ReactElement }): React.JSX.Element {
  const theme = useUiTheme();
  const side = HOVER_CARD.avatar * theme.density.factor;
  const style: ViewStyle = { width: side, height: side, marginRight: theme.spacing(2) };
  if (typeof avatar === 'string') return <Avatar src={avatar} style={style} />;
  const element = avatar as React.ReactElement<{ style?: StyleProp<ViewStyle> }>;
  return React.cloneElement(element, { style: [style, element.props.style] });
}

interface WordsProps extends Pick<HoverCardContentProps, 'title' | 'description' | 'testId'> {
  titleStyle: TextStyle;
  titleIsHeading?: boolean;
  /** Space under the title and under the description, in theme units. */
  under: { title: number; description: number };
}

function Words({ title, description, testId, titleStyle, titleIsHeading = true, under }: WordsProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <>
      {title ? (
        <Text
          {...(titleIsHeading && HEADING)}
          testID={testId('title')}
          style={[titleStyle, { fontWeight: '600', marginBottom: theme.spacing(under.title) }]}
        >
          {title}
        </Text>
      ) : null}
      {description ? (
        <Text
          testID={testId('description')}
          style={[wordsOf(theme, 'body2', 'secondary'), { marginBottom: theme.spacing(under.description) }]}
        >
          {description}
        </Text>
      ) : null}
    </>
  );
}

/** The detailed variant leads with the avatar and sets the words beside it. */
function DetailedHead({ avatar, title, description, testId }: HoverCardContentProps): React.JSX.Element {
  const theme = useUiTheme();
  const words = { title, description, testId, titleStyle: wordsOf(theme, 'h6') };
  if (!avatar) return <Words {...words} under={{ title: 1, description: 1 }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing(2) }}>
      <Portrait avatar={avatar} />
      <View style={{ flexShrink: 1 }}>
        <Words {...words} under={{ title: 0.5, description: 0 }} />
      </View>
    </View>
  );
}

export function HoverCardContent(props: HoverCardContentProps): React.JSX.Element {
  const { variant, title, description, testId, loading, children } = props;
  const theme = useUiTheme();
  if (loading) return <Loading {...props} />;
  const minimal = variant === 'minimal';
  return (
    <>
      {variant === 'detailed' ? (
        <DetailedHead {...props} />
      ) : (
        <Words
          title={title}
          description={description}
          testId={testId}
          titleStyle={wordsOf(theme, minimal ? 'body2' : 'subtitle1')}
          titleIsHeading={!minimal}
          under={{ title: 0.5, description: 0 }}
        />
      )}
      {renderTextChildren(children, wordsOf(theme, 'body1'))}
    </>
  );
}
