import { useTheme } from '@mui/material/styles/index.js';
import { describeFaintMarks, type FaintParts } from './faint-marks.suite';
import { UiProvider } from '../../../../provider/UiProvider';

import { Carousel } from '../../../data-display/Carousel/Carousel';
import { Button } from '../../../form/Button/Button';
import { Pagination } from '../../../navigation/Pagination/Pagination';
import { Card } from '../Card';
import { Skeleton } from '../../Skeleton/Skeleton';

describeFaintMarks('web', { Provider: UiProvider, Card, Skeleton, Carousel, Pagination, Button, useTheme } as unknown as FaintParts);
