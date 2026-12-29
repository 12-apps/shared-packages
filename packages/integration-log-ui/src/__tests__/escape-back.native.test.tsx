import { render } from '@testing-library/react';
import { BackHandler } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEscapeBack } from '../escape-back';

afterEach(() => {
  vi.restoreAllMocks();
});

function Detail({ back }: { back: (() => void) | undefined }): null {
  useEscapeBack(back);
  return null;
}

describe("Android's Back over the open detail", () => {
  it('goes back to the list and is consumed, only while the detail covers it', () => {
    const remove = vi.fn();
    const add = vi.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const back = vi.fn();
    const { rerender } = render(<Detail back={undefined} />);
    expect(add).not.toHaveBeenCalled();

    rerender(<Detail back={back} />);
    expect(add).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    const press = add.mock.calls[0]?.[1] as () => boolean;
    expect(press()).toBe(true);
    expect(back).toHaveBeenCalledTimes(1);

    rerender(<Detail back={undefined} />);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
