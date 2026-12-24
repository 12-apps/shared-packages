import { Button } from './Button';
import { quietButtonsOnAWash } from './__tests__/on-wash.suite';
import { UiProvider } from '../../../provider/UiProvider';
import { Box } from '../../layout/Box/Box';

quietButtonsOnAWash({ Button, Box, Provider: UiProvider });
