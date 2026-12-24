import { Button } from './Button.native';
import { quietButtonsOnAWash } from './__tests__/on-wash.suite';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';

quietButtonsOnAWash({ Button, Box, Provider: UiProvider });
