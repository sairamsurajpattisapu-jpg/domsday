"use client";

import React from "react";

interface Props {
  children: React.ReactNode;
  fallbackLabel?: string;
}

interface State {
  hasError: boolean;
}

export class SeatPovErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-[#292929] bg-[#111111] p-5 text-center text-xs text-[#A3A3A3]">
          <p className="font-medium text-[#F5F5F5]">
            3D Seat Preview Unavailable
          </p>
          <p className="mt-1">
            {this.props.fallbackLabel ||
              "You can continue selecting seats on the 2D auditorium map."}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="btn-secondary mt-3 rounded px-3 py-1.5 text-[11px]"
          >
            Retry 3D Preview
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
