// A second, sharp (2x) screen for the pictures: the Macs of GitHub Actions only have a 1x screen.
#import <Cocoa/Cocoa.h>
@interface CGVirtualDisplayMode : NSObject
- (instancetype)initWithWidth:(NSUInteger)w height:(NSUInteger)h refreshRate:(double)r;
@end
@interface CGVirtualDisplaySettings : NSObject
@property(nonatomic) unsigned int hiDPI;
@property(nonatomic, retain) NSArray<CGVirtualDisplayMode *> *modes;
@end
@interface CGVirtualDisplayDescriptor : NSObject
@property(nonatomic) unsigned int vendorID, productID, serialNum, maxPixelsWide, maxPixelsHigh;
@property(nonatomic) CGSize sizeInMillimeters;
@property(nonatomic, retain) NSString *name;
@property(nonatomic, retain) dispatch_queue_t queue;
@end
@interface CGVirtualDisplay : NSObject
@property(nonatomic, readonly) unsigned int displayID;
- (instancetype)initWithDescriptor:(CGVirtualDisplayDescriptor *)d;
- (BOOL)applySettings:(CGVirtualDisplaySettings *)s;
@end
int main(void) {
  CGVirtualDisplayDescriptor *d = [CGVirtualDisplayDescriptor new];
  d.name = @"Pictures"; d.vendorID = 0x1234; d.productID = 1; d.serialNum = 1;
  d.maxPixelsWide = 3200; d.maxPixelsHigh = 2000; d.sizeInMillimeters = CGSizeMake(340, 212);
  d.queue = dispatch_get_main_queue();
  CGVirtualDisplay *v = [[CGVirtualDisplay alloc] initWithDescriptor:d];
  CGVirtualDisplaySettings *s = [CGVirtualDisplaySettings new];
  s.hiDPI = 1; s.modes = @[ [[CGVirtualDisplayMode alloc] initWithWidth:1600 height:1000 refreshRate:60] ];
  BOOL ok = [v applySettings:s]; sleep(2);
  CGDirectDisplayID old = CGMainDisplayID(); CGDisplayConfigRef c;
  CGBeginDisplayConfiguration(&c);
  CGConfigureDisplayOrigin(c, v.displayID, 0, 0); CGConfigureDisplayOrigin(c, old, 1600, 0);
  CGError e = CGCompleteDisplayConfiguration(c, kCGConfigureForSession); sleep(1);
  CGDisplayModeRef m = CGDisplayCopyDisplayMode(v.displayID);
  printf("display %u ok %d error %d, main now %u, points %zu, pixels %zu\n", v.displayID, ok, e, CGMainDisplayID(), CGDisplayModeGetWidth(m), CGDisplayModeGetPixelWidth(m));
  fflush(stdout); [[NSRunLoop mainRunLoop] run]; return 0;
}
