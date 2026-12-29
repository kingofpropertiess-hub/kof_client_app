/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

// Native modules have no JSI/native bridge in Jest — stub them so the tree can render.
jest.mock('react-native-razorpay', () => ({ __esModule: true, default: {} }));
jest.mock('react-native-video', () => ({ __esModule: true, default: 'Video' }));

import App from '../App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
