import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { AppFrame } from './AppFrame.native';

function Shell({ wide, mounts }: { wide: boolean; mounts: { count: number } }): React.JSX.Element {
  const Page = React.useCallback(() => {
    React.useEffect(() => {
      mounts.count += 1;
    }, []);
    return null;
  }, [mounts]);
  return (
    <AppFrame direction={wide ? 'column' : 'row'} dataTestId="frame">
      <AppFrame.Row contents={!wide} dataTestId="row">
        <AppFrame.Column bottomInset="60px" bottomBar={{ docked: true }} dataTestId="column">
          <AppFrame.Main dataTestId="content">
            <Page />
          </AppFrame.Main>
        </AppFrame.Column>
      </AppFrame.Row>
    </AppFrame>
  );
}

describe('AppFrame (native)', () => {
  it('fills the window in its direction and clips', () => {
    render(<Shell wide={false} mounts={{ count: 0 }} />);
    expect(screen.getByTestId('frame')).toHaveStyle({ flexDirection: 'row', overflowX: 'hidden' });
  });

  it('keeps the row across the breakpoint: a flex row wide, the frame\'s direction as contents', () => {
    const mounts = { count: 0 };
    const { rerender } = render(<Shell wide mounts={mounts} />);
    const row = screen.getByTestId('row');
    expect(row).toHaveStyle({ flexDirection: 'row', position: 'relative' });
    rerender(<Shell wide={false} mounts={mounts} />);
    expect(screen.getByTestId('row')).toBe(row);
    expect(row).toHaveStyle({ flexDirection: 'row' });
    expect(mounts.count).toBe(1);
  });

  it('draws the column, and the main region as a layer-0 view around a padded scroller', () => {
    render(<Shell wide mounts={{ count: 0 }} />);
    expect(screen.getByTestId('column')).toHaveStyle({ flexDirection: 'column', overflowX: 'hidden' });
    expect(screen.getByTestId('content')).toHaveStyle({ position: 'relative', zIndex: '0' });
    expect(screen.getByTestId('content-viewport')).toBeInTheDocument();
  });

  it('pads the scroller by the gutter in spacing units (the breakpoint pick is `spacingAt`\'s, tested on its own)', () => {
    render(
      <>
        <AppFrame.Main p={3} dataTestId="wide" />
        <AppFrame.Main p={{ xs: 1 }} dataTestId="narrow" />
      </>,
    );
    expect(screen.getByTestId('wide-viewport').firstElementChild).toHaveStyle({ paddingTop: '24px', paddingLeft: '24px' });
    expect(screen.getByTestId('narrow-viewport').firstElementChild).toHaveStyle({ paddingTop: '8px' });
  });

  it('widens the scroller\'s end padding to the end room in px, never under the gutter', () => {
    render(
      <>
        <AppFrame.Main p={2} endRoom={40} dataTestId="room" />
        <AppFrame.Main p={3} endRoom="8px" dataTestId="small" />
        <AppFrame.Main p={2} endRoom="var(--x)" dataTestId="css" />
      </>,
    );
    expect(screen.getByTestId('room-viewport').firstElementChild).toHaveStyle({ paddingLeft: '16px', paddingRight: '40px' });
    expect(screen.getByTestId('small-viewport').firstElementChild).toHaveStyle({ paddingRight: '24px' });
    expect(screen.getByTestId('css-viewport').firstElementChild).toHaveStyle({ paddingRight: '16px' });
  });
});
