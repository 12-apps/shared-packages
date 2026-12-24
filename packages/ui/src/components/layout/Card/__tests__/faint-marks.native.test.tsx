import { describeFaintMarks, type FaintParts } from './faint-marks.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme as useTheme } from '../../../../provider/use-ui-theme.native';
import { Carousel } from '../../../data-display/Carousel/Carousel.native';
import { Button } from '../../../form/Button/Button.native';
import { Pagination } from '../../../navigation/Pagination/Pagination.native';
import { Tabs } from '../../../navigation/Tabs/Tabs.native';
import { Box } from '../../Box/Box.native';
import { Card } from '../Card.native';
import { Skeleton } from '../../Skeleton/Skeleton.native';

describeFaintMarks('native', { Provider: UiProvider, Card, Box, Skeleton, Carousel, Pagination, Button, Tabs, useTheme } as unknown as FaintParts);
