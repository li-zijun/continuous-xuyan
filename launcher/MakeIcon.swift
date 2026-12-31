// swift MakeIcon.swift path/to/Yanxu.iconset
// iconutil -c icns path/to/Yanxu.iconset -o path/to/Yanxu.icns
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

guard CommandLine.arguments.count == 2 else {
  FileHandle.standardError.write(Data("Usage: swift MakeIcon.swift OUTPUT.iconset\n".utf8))
  exit(64)
}
let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(
    colorSpace: rgb,
    components: [
      CGFloat((hex >> 16) & 255) / 255,
      CGFloat((hex >> 8) & 255) / 255,
      CGFloat(hex & 255) / 255,
      alpha,
    ])!
}

// A continuous-curvature tile in a 1024-point design grid, drawn about the origin.
func tile() -> CGPath {
  let p = CGMutablePath()
  p.move(to: CGPoint(x: 0, y: -414))
  for n in 0..<4 {
    let t = CGAffineTransform(rotationAngle: CGFloat(n) * .pi / 2)
    func v(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
      CGPoint(x: x, y: y).applying(t)
    }
    p.addLine(to: v(156, -414))
    p.addCurve(to: v(361, -361), control1: v(266, -414), control2: v(321, -401))
    p.addCurve(to: v(414, -156), control1: v(401, -321), control2: v(414, -266))
  }
  p.closeSubpath()
  return p
}

func draw(_ c: CGContext, pixels: Int) {
  let small = pixels <= 32
  c.translateBy(x: 512, y: 520)
  let shape = tile()
  c.saveGState()
  c.setShadow(offset: CGSize(width: 0, height: -14), blur: 26, color: color(0x00251D, 0.29))
  c.setFillColor(color(0x087B68))
  c.addPath(shape)
  c.fillPath()
  c.restoreGState()

  c.saveGState()
  c.addPath(shape)
  c.clip()
  let gradient = CGGradient(
    colorsSpace: rgb,
    colors: [color(0x19A38B), color(0x087B68), color(0x004F46)] as CFArray,
    locations: [0, 0.52, 1])!
  c.drawLinearGradient(
    gradient, start: CGPoint(x: -185, y: 414),
    end: CGPoint(x: 185, y: -414),
    options: [.drawsAfterEndLocation, .drawsBeforeStartLocation])
  let light = CGGradient(
    colorsSpace: rgb,
    colors: [color(0x91FFE0, 0.17), color(0x80FFE0, 0)] as CFArray,
    locations: [0, 1])!
  let focal = CGPoint(x: -240, y: 430)
  c.drawRadialGradient(
    light, startCenter: focal, startRadius: 0,
    endCenter: focal, endRadius: 600, options: [])
  if pixels > 32 {
    c.setStrokeColor(color(0xC2FFF0, 0.3))
    c.setLineWidth(7)
    c.addPath(shape)
    c.strokePath()
  }
  c.restoreGState()

  func orbit(_ angle: CGFloat, _ tint: CGColor, _ radius: CGFloat, _ width: CGFloat) {
    c.saveGState()
    c.rotate(by: angle)
    c.setStrokeColor(tint)
    c.setLineWidth(width)
    c.strokeEllipse(in: CGRect(x: -306, y: -radius, width: 612, height: 2 * radius))
    c.restoreGState()
  }
  let tilt = CGFloat.pi * 0.188
  if !small {
    orbit(-tilt, color(0x8CF6D8, 0.62), 171, 30)
  }
  c.saveGState()
  c.setShadow(offset: CGSize(width: 0, height: -6), blur: 10, color: color(0x003F34, 0.25))
  orbit(tilt, color(0xFFFFFF), small ? 182 : 171, small ? 57 : 40)
  c.restoreGState()

  c.saveGState()
  c.rotate(by: tilt)
  let t: CGFloat = 0.43
  let point = CGPoint(x: 306 * cos(t), y: (small ? 182 : 171) * sin(t))
  let r: CGFloat = small ? 67 : 53
  let node = CGRect(x: point.x - r, y: point.y - r, width: 2 * r, height: 2 * r)
  c.setFillColor(color(0x087B68))
  c.fillEllipse(in: node.insetBy(dx: -15, dy: -15))
  c.setFillColor(color(0xAEFFDF))
  c.fillEllipse(in: node)
  c.restoreGState()

  c.saveGState()
  c.setShadow(offset: CGSize(width: 0, height: -4), blur: 10, color: color(0x003329, 0.22))
  let sparkle = CGMutablePath()
  let h: CGFloat = small ? 115 : 126
  let k: CGFloat = small ? 30 : 25
  sparkle.move(to: CGPoint(x: 0, y: h))
  for i in 0..<4 {
    let t = CGAffineTransform(rotationAngle: CGFloat(i) * .pi / 2)
    sparkle.addCurve(
      to: CGPoint(x: -h, y: 0).applying(t),
      control1: CGPoint(x: -k, y: k).applying(t),
      control2: CGPoint(x: -k, y: k).applying(t))
  }
  sparkle.closeSubpath()
  c.setFillColor(color(0xFFFFFF))
  c.setStrokeColor(color(0xFFFFFF))
  c.setLineJoin(.round)
  c.setLineWidth(small ? 22 : 13)
  c.addPath(sparkle)
  c.drawPath(using: .fillStroke)
  c.restoreGState()
}

func raster(_ points: Int, scale: Int) throws {
  let pixels = points * scale
  let side = max(512, pixels)
  func context(_ n: Int) -> CGContext {
    CGContext(
      data: nil, width: n, height: n, bitsPerComponent: 8, bytesPerRow: n * 4,
      space: rgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  }
  let c = context(side)
  c.scaleBy(x: CGFloat(side) / 1024, y: CGFloat(side) / 1024)
  draw(c, pixels: pixels)
  let result = context(pixels)
  result.interpolationQuality = .high
  result.draw(c.makeImage()!, in: CGRect(x: 0, y: 0, width: pixels, height: pixels))
  let suffix = scale == 2 ? "@2x" : ""
  let file = output.appendingPathComponent("icon_\(points)x\(points)\(suffix).png")
  let dest = CGImageDestinationCreateWithURL(
    file as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, result.makeImage()!, nil)
  guard CGImageDestinationFinalize(dest) else { throw CocoaError(.fileWriteUnknown) }
}

for points in [16, 32, 128, 256, 512] {
  try raster(points, scale: 1)
  try raster(points, scale: 2)
}
