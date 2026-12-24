import { useEffect, useRef, useState } from 'react';

// Rich text formatting functions
const formatText = (command: string, value?: string) => {
  document.execCommand(command, false, value);
};

// Editable state: what is typed, how long it is, and which formats apply at the
// caret. Kept apart from the markup below.
export const useRichEditorState = ({
  value,
  onChange }: {
  value?: string;
  onChange?: (html: string) => void;
}) => {
  const [focused, setFocused] = useState(false);
  const [characterCount, setCharacterCount] = useState(0);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    list: false,
    orderedList: false,
    quote: false,
    code: false });
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (contentRef.current && value !== undefined) {
      if (contentRef.current.innerHTML !== value) {
        contentRef.current.innerHTML = value;
      }
      setCharacterCount(contentRef.current.innerText.length);
    }
  }, [value]);

  const handleInput = () => {
    if (contentRef.current) {
      const html = contentRef.current.innerHTML;
      onChange?.(html);
      setCharacterCount(contentRef.current.innerText.length);
      updateActiveFormats();
    }
  };

  const updateActiveFormats = () => {
    setActiveFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      list: document.queryCommandState('insertUnorderedList'),
      orderedList: document.queryCommandState('insertOrderedList'),
      quote: false,
      code: false });
  };

  const handleFormat = (command: string, value?: string) => {
    formatText(command, value);
    updateActiveFormats();
    contentRef.current?.focus();
  };

  return {
    focused,
    setFocused,
    characterCount,
    activeFormats,
    contentRef,
    handleInput,
    handleFormat,
    updateActiveFormats };
};
