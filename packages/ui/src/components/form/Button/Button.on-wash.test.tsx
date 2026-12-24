import { Button } from './Button';
import { quietButtonsOnAWash } from './Button.on-wash.suite';
import { UiProvider } from '../../../provider/UiProvider';
import { Box } from '../../layout/Box/Box';

quietButtonsOnAWash({ Button, Box, Provider: UiProvider });
